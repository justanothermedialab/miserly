/**
 * backups.test.ts: the daily copy of the data file (db/backups.ts). That going back to a copy finds everything
 * there, that a copy that fails costs nothing (the data file, the good copies, the server), and that a
 * half-made one never passes for a good one. On real files in a temp folder, with made-up data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import type { Database as Sqlite } from 'better-sqlite3';
import { createDb, type Db } from '../src/lib/server/db/client';
import { runMigrations } from '../src/lib/server/db/migrate';
import { accountBalance } from '../src/lib/server/db/balances';
import * as schema from '../src/lib/server/db/schema';
import { createAdmin, verifyCredentials } from '../src/lib/server/auth/users';
import { createTransaction } from '../src/lib/server/transactions';
import { exclusiveWrite, writeRequest } from '../src/lib/server/write-gate';
import { backupsDir, backupStatus, listBackups, lookForBackup, makeBackup, problemOf, BACKUPS_KEPT, ROOM_LEFT, type BackupOptions } from '../src/lib/server/db/backups';

let dir = '';
let file = '';
let app: Db;
let alice = '';
const bank = randomUUID();
let errors: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'miserly-backups-'));
	file = path.join(dir, 'miserly.db');
	runMigrations(file);
	app = createDb(file);
	errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
	if (app.sqlite.open) app.sqlite.close();
	fs.rmSync(dir, { recursive: true, force: true });
	errors.mockRestore();
});

/** A login, an account and `rows` transactions of ₹1.01, ₹2.01, …; most of it still in the -wal file. */
async function fill(rows = 40) {
	alice = (await createAdmin(app.db, { username: 'alice', displayName: 'Alice', password: 'alice-password-123' })).id;
	app.db.insert(schema.accounts).values({ id: bank, ownerId: alice, name: 'HDFC Salary', type: 'bank', currency: 'INR', openingPaise: 50_000_00, openingDate: '2024-01-01' }).run();
	for (let i = 1; i <= rows; i++) await spend(i * 100 + 1, `Row ${i}`);
}
const spend = (paise: number, notes: string, to = app) => createTransaction(to, { userId: alice }, { accountId: bank, date: '2026-12-01', amountPaise: -paise, notes });

/** Every row of every table: what "everything" means here. */
function everything(sqlite: Sqlite): Record<string, unknown[]> {
	const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").pluck().all() as string[];
	return Object.fromEntries(tables.map((t) => [t, sqlite.prepare(`SELECT * FROM "${t}"`).all()]));
}
function inside(copy: string) {
	const c = new Database(copy, { readonly: true });
	try {
		return everything(c);
	} finally {
		c.close();
	}
}
const look = (opts: BackupOptions = {}) => lookForBackup(app.sqlite, file, opts);
const inFolder = () => fs.readdirSync(backupsDir(file)).sort();
const failWith = (code: string) => Object.assign(new Error(code), { code });

describe('the copy', () => {
	it('holds every row of every table, the ones not yet folded into the data file too, as one plain file', async () => {
		await fill();
		expect(fs.statSync(`${file}-wal`).size).toBeGreaterThan(0);
		const copy = await makeBackup(app.sqlite, file, { day: '2026-12-24' });
		expect(copy).toBe(path.join(dir, 'backups', 'miserly-2026-12-24.db'));
		expect(inside(copy)).toEqual(everything(app.sqlite));
		expect(inside(copy).transactions).toHaveLength(40);
		expect(inFolder()).toEqual(['miserly-2026-12-24.db']);
	});

	it('put back in the data file’s place, opens with everything there, signs in, and takes new rows', async () => {
		await fill();
		await look({ day: '2026-12-24' });
		const then = everything(app.sqlite);
		const balance = accountBalance(app.sqlite, bank);
		// Then the damage: rows added and all of them deleted, and Miserly ended without closing the file.
		await spend(9_999_00, 'After the copy');
		app.sqlite.prepare('DELETE FROM transactions').run();
		const lost = path.join(dir, 'before');
		fs.mkdirSync(lost);
		app.sqlite.close();

		// The guide's steps: the old file (and any -wal, -shm) moved away, the copy in its place.
		for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('miserly.db'))) fs.renameSync(path.join(dir, f), path.join(lost, f));
		fs.copyFileSync(path.join(backupsDir(file), 'miserly-2026-12-24.db'), file);

		expect(runMigrations(file).applied).toBe(0);
		app = createDb(file);
		expect(everything(app.sqlite)).toEqual(then);
		expect(accountBalance(app.sqlite, bank)).toBe(balance);
		expect(await verifyCredentials(app.db, 'alice', 'alice-password-123')).toBeTruthy();
		await spend(10_00, 'After going back');
		expect(accountBalance(app.sqlite, bank)).toBe(balance - 10_00);
		// The next day's copy holds the life after going back.
		await look({ day: '2026-12-25' });
		expect(inside(path.join(backupsDir(file), 'miserly-2026-12-25.db')).transactions).toHaveLength(41);
	});

	it('is whole when rows are saved while it is being made, and has them', async () => {
		await fill(5);
		// Big enough to take many turns.
		const pad = app.sqlite.prepare('UPDATE transactions SET notes = ? WHERE notes = ?');
		for (let i = 1; i <= 5; i++) pad.run('x'.repeat(1_500_000), `Row ${i}`);
		let turns = 0;
		const copy = await makeBackup(app.sqlite, file, {
			day: '2026-12-24',
			copy: (source, to) =>
				source.backup(to, {
					progress: () => {
						if (++turns === 3) app.sqlite.prepare("UPDATE accounts SET name = 'Saved meanwhile'").run();
						return 100;
					}
				})
		});
		expect(turns).toBeGreaterThan(5);
		expect(inside(copy)).toEqual(everything(app.sqlite));
		expect((inside(copy).accounts as { name: string }[])[0]!.name).toBe('Saved meanwhile');
	});
});

describe('once a day, the last 10', () => {
	it('makes one a day, and none before setup', async () => {
		await look({ day: '2026-12-24' });
		expect(fs.existsSync(backupsDir(file))).toBe(false);
		expect(backupStatus(file)).toEqual({ last: null, problem: null });
		await fill(1);
		await look({ day: '2026-12-24' });
		const first = fs.statSync(path.join(backupsDir(file), 'miserly-2026-12-24.db')).mtimeMs;
		await spend(5_00, 'Later that day');
		await look({ day: '2026-12-24' });
		expect(fs.statSync(path.join(backupsDir(file), 'miserly-2026-12-24.db')).mtimeMs).toBe(first);
		expect(backupStatus(file)).toEqual({ last: fs.statSync(path.join(backupsDir(file), 'miserly-2026-12-24.db')).mtime.toISOString(), problem: null });
	});

	it('keeps the last 10 and never touches a file it did not name', async () => {
		await fill(1);
		fs.mkdirSync(backupsDir(file));
		fs.writeFileSync(path.join(backupsDir(file), 'before the import.db'), 'mine');
		for (let d = 1; d <= 13; d++) await look({ day: `2026-12-${String(d).padStart(2, '0')}` });
		expect(listBackups(file)).toHaveLength(BACKUPS_KEPT);
		expect(listBackups(file)[0]).toBe('miserly-2026-12-04.db');
		expect(inFolder()).toContain('before the import.db');
	});

	it('waits for an import, which is one long open transaction', async () => {
		await fill(1);
		let importing!: () => void;
		// As in the app: the import is itself a writing request.
		const run = writeRequest(() => exclusiveWrite(() => new Promise<void>((r) => (importing = r))));
		await new Promise((r) => setTimeout(r, 20));
		const made = look({ day: '2026-12-24' });
		await new Promise((r) => setTimeout(r, 50));
		expect(listBackups(file)).toEqual([]);
		importing();
		await run;
		await made;
		expect(listBackups(file)).toEqual(['miserly-2026-12-24.db']);
	});
});

describe('a copy that fails', () => {
	/** The day before's copy is there and good; today's fails as told. Nothing may be worse for it. */
	async function failing(opts: BackupOptions, problem: string, spoil?: () => void, repair?: () => void) {
		await fill();
		await look({ day: '2026-12-23' });
		const good = path.join(backupsDir(file), 'miserly-2026-12-23.db');
		const before = fs.existsSync(good) ? fs.readFileSync(good) : null;
		const data = everything(app.sqlite);
		spoil?.();
		await expect(look({ day: '2026-12-24', ...opts })).resolves.toBeUndefined();

		expect(backupStatus(file).problem).toBe(problem);
		expect(listBackups(file).includes('miserly-2026-12-24.db')).toBe(false);
		// The data file: the same rows, sound, and still saved to.
		expect(everything(app.sqlite)).toEqual(data);
		expect(app.sqlite.pragma('integrity_check', { simple: true })).toBe('ok');
		await spend(7_00, 'Still working');
		// Said once in the log, not every quarter of an hour.
		await look({ day: '2026-12-24', ...opts });
		expect(errors).toHaveBeenCalledTimes(1);

		repair?.();
		if (before) {
			expect(fs.readFileSync(good).equals(before)).toBe(true);
			expect(inFolder()).toEqual(['miserly-2026-12-23.db']);
		}
		// Put right: the next look makes it, and the problem is gone.
		await look({ day: '2026-12-24' });
		expect(backupStatus(file).problem).toBeNull();
		expect(inside(path.join(backupsDir(file), 'miserly-2026-12-24.db'))).toEqual(everything(app.sqlite));
	}

	it('for want of room isn’t started: the data file needs what is left', () =>
		failing({ freeBytes: () => ROOM_LEFT + 1000, copy: () => Promise.reject(new Error('should not have started')) }, 'space'));

	it('on a disk that fills up halfway leaves no half-made file', () =>
		failing(
			{
				copy: async (source, to) => {
					await source.backup(to);
					fs.truncateSync(to, 40_960);
					throw failWith('SQLITE_FULL');
				}
			},
			'space'
		));

	it('because the folder can’t be written to', () => {
		const aside = path.join(dir, 'aside');
		const backups = path.join(dir, 'backups');
		return failing(
			{},
			'folder',
			// A file where the folder should be: refused on every system, an administrator's too.
			() => (fs.renameSync(backups, aside), fs.writeFileSync(backups, '')),
			() => (fs.rmSync(backups), fs.renameSync(aside, backups))
		);
	});

	it('cut short without a word is found by the check, not kept', () =>
		failing(
			{
				copy: async (source, to) => {
					await source.backup(to);
					fs.truncateSync(to, Math.floor(fs.statSync(to).size / 2 / 4096) * 4096);
				}
			},
			'damaged'
		));

	it('with a page of it blank is found by the check, not kept', () =>
		failing(
			{
				copy: async (source, to) => {
					await source.backup(to);
					const fd = fs.openSync(to, 'r+');
					const root = source.prepare("SELECT rootpage FROM sqlite_master WHERE name = 'transactions'").pluck().get() as number;
					fs.writeSync(fd, Buffer.alloc(4096), 0, 4096, (root - 1) * 4096);
					fs.closeSync(fd);
				}
			},
			'damaged'
		));

	it('doesn’t use up the good ones, however many days it fails', async () => {
		await fill(1);
		for (let d = 1; d <= 10; d++) await look({ day: `2026-12-${String(d).padStart(2, '0')}` });
		const kept = listBackups(file);
		for (let d = 11; d <= 25; d++) await look({ day: `2026-12-${d}`, copy: () => Promise.reject(failWith('ENOSPC')) });
		expect(listBackups(file)).toEqual(kept);
	});
});

describe('a half-made copy', () => {
	it('left by a crash is not counted as today’s, and goes when the next is made', async () => {
		await fill();
		fs.mkdirSync(backupsDir(file));
		for (const f of ['miserly-2026-12-24.db.part', 'miserly-2026-12-24.db.part-journal', 'miserly-2026-12-20.db.part']) {
			fs.writeFileSync(path.join(backupsDir(file), f), 'half');
		}
		expect(backupStatus(file).last).toBeNull();
		await look({ day: '2026-12-24' });
		expect(inFolder()).toEqual(['miserly-2026-12-24.db']);
		expect(inside(path.join(backupsDir(file), 'miserly-2026-12-24.db'))).toEqual(everything(app.sqlite));
	});

	it('cut off by Miserly closing is no failure', async () => {
		await fill();
		app.sqlite.prepare("UPDATE transactions SET notes = ? WHERE notes = 'Row 1'").run('x'.repeat(3_000_000));
		const made = look({ day: '2026-12-24' });
		setTimeout(() => app.sqlite.close(), 1);
		await expect(made).resolves.toBeUndefined();
		expect(errors).not.toHaveBeenCalled();
		// It either finished first or is not there at all.
		for (const f of listBackups(file)) expect(inside(path.join(backupsDir(file), f)).transactions).toHaveLength(40);
	});
});

it('names the problem from the error’s own code', () => {
	expect(['ENOSPC', 'SQLITE_FULL', 'EACCES', 'EPERM', 'EROFS', 'SQLITE_CANTOPEN', 'SQLITE_READONLY_DIRECTORY', 'SQLITE_CORRUPT', 'SQLITE_NOTADB', 'SQLITE_IOERR'].map((c) => problemOf(failWith(c)))).toEqual([
		'space', 'space', 'folder', 'folder', 'folder', 'folder', 'folder', 'damaged', 'damaged', 'other'
	]);
});
