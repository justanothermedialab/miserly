/**
 * backups.ts: one copy of the data file a day, made while Miserly runs.
 * ============================================================================
 *   - `backups` beside the data file, `miserly-2026-12-24.db`, the last 10 kept.
 *   - A copy is written as `….db.part`, opened and checked, and only then given its name. So a file
 *     with a copy's name is a whole one: a full disk, a stop or a crash halfway leaves a `.part`,
 *     which the next try deletes.
 *   - Old copies go only after a new one is in place, so failures never use up the good ones.
 *   - A failure never reaches a request or the data file. It is kept in memory for Settings, and
 *     tried again at the next look (every 15 minutes).
 *   - It copies through SQLite's own backup, a few pages at a time, so pages are served meanwhile
 *     and what is saved during it is in the copy.
 * The day is the server's (UTC in Docker). Nothing is copied before setup: an empty file is no backup.
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { Database as BetterSqlite3Database } from 'better-sqlite3';
import { formatDate, systemClock, today } from '@miserly/core';
import { writeRequest } from '../write-gate';

export const BACKUPS_KEPT = 10;
/** Left free after a copy: the data file itself needs room to be saved to. */
export const ROOM_LEFT = 50 * 1024 * 1024;
const FIRST_LOOK_MS = 5_000;
const LOOK_EVERY_MS = 15 * 60_000;

const NAME = /^miserly-\d{4}-\d{2}-\d{2}\.db$/u;
const PART = /^miserly-\d{4}-\d{2}-\d{2}\.db\.part(-journal|-wal|-shm)?$/u;

/** Why a copy wasn't made: no room, a folder that can't be written to, a copy that isn't whole. */
export type BackupProblem = 'space' | 'folder' | 'damaged' | 'other';

export interface BackupStatus {
  /** When the newest copy was made (ISO), null when there is none. */
  readonly last: string | null;
  /** Why the latest try failed; null when it worked or none has been due. */
  readonly problem: BackupProblem | null;
}

/** What a test can stand in for: the day, the disk's room and the copying itself. */
export interface BackupOptions {
  readonly day?: string;
  readonly freeBytes?: (dir: string) => number;
  readonly copy?: (source: BetterSqlite3Database, to: string) => Promise<unknown>;
}

class NoRoomError extends Error {}
class DamagedCopyError extends Error {}

export const backupsDir = (dbFile: string) => path.join(path.dirname(dbFile), 'backups');

/** The finished copies, oldest first. A folder that isn't there, or can't be read, has none. */
export function listBackups(dbFile: string): string[] {
  try {
    return fs.readdirSync(backupsDir(dbFile)).filter((f) => NAME.test(f)).sort();
  } catch {
    return [];
  }
}

const serverDay = () => formatDate(today(systemClock()));

/** Free space for this user. A disk that can't say (some network ones) isn't held against the copy. */
function freeBytes(dir: string): number {
  try {
    const s = fs.statfsSync(dir);
    return s.blocks > 0 ? s.bavail * s.bsize : Infinity;
  } catch {
    return Infinity;
  }
}

const sizeOf = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;

function clearParts(dir: string): void {
  for (const f of fs.readdirSync(dir)) if (PART.test(f)) fs.rmSync(path.join(dir, f), { force: true });
}

/** Opens the copy as Miserly would, and makes it one plain file (a copy of a WAL file is WAL too). */
function checkCopy(file: string, version: number): void {
  const copy = new Database(file, { fileMustExist: true });
  try {
    copy.pragma('journal_mode = DELETE');
    const said = copy.pragma('quick_check(1)', { simple: true });
    if (said !== 'ok') throw new DamagedCopyError(`the copy failed its check: ${String(said)}`);
    if (copy.pragma('user_version', { simple: true }) !== version) throw new DamagedCopyError('the copy is not of the same version');
  } finally {
    copy.close();
  }
}

/** Make the day's copy, or throw and leave the good ones as they were. Returns its path. */
export async function makeBackup(sqlite: BetterSqlite3Database, dbFile: string, opts: BackupOptions = {}): Promise<string> {
  const dir = backupsDir(dbFile);
  const file = path.join(dir, `miserly-${opts.day ?? serverDay()}.db`);
  const part = `${file}.part`;
  fs.mkdirSync(dir, { recursive: true });
  clearParts(dir);
  const need = sizeOf(dbFile) + sizeOf(`${dbFile}-wal`) + ROOM_LEFT;
  if ((opts.freeBytes ?? freeBytes)(dir) < need) throw new NoRoomError('not enough free space on the disk');
  try {
    await (opts.copy ?? ((source, to) => source.backup(to)))(sqlite, part);
    checkCopy(part, sqlite.pragma('user_version', { simple: true }) as number);
    fs.renameSync(part, file);
  } catch (err) {
    try {
      clearParts(dir);
    } catch {
      // Still held by something: the next try deletes it, and its name never passes for a copy.
    }
    throw err;
  }
  for (const old of listBackups(dbFile).slice(0, -BACKUPS_KEPT)) {
    if (path.join(dir, old) === file) continue;
    try {
      fs.rmSync(path.join(dir, old), { force: true });
    } catch {
      // Open somewhere: it goes after the next copy.
    }
  }
  return file;
}

/** The problem in Settings' terms, from the error's own kind or code. */
export function problemOf(err: unknown): BackupProblem {
  if (err instanceof NoRoomError) return 'space';
  if (err instanceof DamagedCopyError) return 'damaged';
  const code = String((err as { code?: unknown } | null)?.code ?? '');
  if (code === 'ENOSPC' || code === 'EDQUOT' || code === 'SQLITE_FULL') return 'space';
  if (/^SQLITE_(CORRUPT|NOTADB)/u.test(code)) return 'damaged';
  if (/^(EACCES|EPERM|EROFS|EEXIST|ENOTDIR|ENOENT)$|^SQLITE_(CANTOPEN|READONLY|PERM)/u.test(code)) return 'folder';
  return 'other';
}

let problem: BackupProblem | null = null;
let said = '';
let running: Promise<void> | null = null;
let timers: NodeJS.Timeout[] = [];

const isSetUp = (sqlite: BetterSqlite3Database) => sqlite.prepare('SELECT 1 FROM users LIMIT 1').get() !== undefined;

async function backupIfDue(sqlite: BetterSqlite3Database, dbFile: string, opts: BackupOptions): Promise<void> {
  const day = opts.day ?? serverDay();
  try {
    if (!sqlite.open || !isSetUp(sqlite)) return;
    if (!listBackups(dbFile).includes(`miserly-${day}.db`)) {
      // Counted as a write under way, so an import (one long transaction) is never open during it.
      await writeRequest(() => makeBackup(sqlite, dbFile, { ...opts, day }));
    }
    problem = null;
    said = '';
  } catch (err) {
    if (!sqlite.open) return; // Miserly stopped halfway: nothing went wrong, and the next start tries again.
    problem = problemOf(err);
    const message = err instanceof Error ? err.message : String(err);
    if (message !== said) console.error(`[miserly] today's backup was not made: ${message}`);
    said = message;
  }
}

/** Make today's copy if there is none yet. Never throws; one at a time. */
export function lookForBackup(sqlite: BetterSqlite3Database, dbFile: string, opts: BackupOptions = {}): Promise<void> {
  running ??= backupIfDue(sqlite, dbFile, opts).finally(() => (running = null));
  return running;
}

/** Look soon after the start, then every 15 minutes. The timers never keep the process alive. */
export function startBackups(sqlite: BetterSqlite3Database, dbFile: string): void {
  stopBackups();
  const look = () => void lookForBackup(sqlite, dbFile);
  timers = [setTimeout(look, FIRST_LOOK_MS), setInterval(look, LOOK_EVERY_MS)];
  for (const t of timers) t.unref();
}

export function stopBackups(): void {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

/** For Settings: when the newest copy was made, and why the latest try failed. */
export function backupStatus(dbFile: string): BackupStatus {
  const newest = listBackups(dbFile).at(-1);
  let last: string | null = null;
  try {
    if (newest) last = fs.statSync(path.join(backupsDir(dbFile), newest)).mtime.toISOString();
  } catch {
    // Gone since, or a folder that lists its files and shows nothing of them: Settings still opens.
  }
  return { last, problem };
}
