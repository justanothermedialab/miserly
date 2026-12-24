/**
 * settings-backups.integration.test.ts: what Settings says of the daily backups (SET1 RD9), through the real
 * route: when the last was made, by the viewer's own day and clock, and what went wrong with today's.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'miserly-settings-backups-'));
const file = path.join(dir, 'miserly.db');
process.env.MISERLY_DB_PATH = file;

import { formatMoment } from '../src/lib/dates';
import { createAdmin, createMember } from '../src/lib/server/auth/users';
import type { AuthedUser } from '../src/lib/server/auth/session';
import { withTimeZone } from '../src/lib/server/clock';
import { backupsDir, listBackups, lookForBackup } from '../src/lib/server/db/backups';
import { getDb } from '../src/lib/server/db/instance';
import { load } from '../src/routes/settings/+page.server';

let alice: AuthedUser;
let bob: AuthedUser;
/** Settings as `user` in `zone` is told of the backups. */
async function told(user = alice, zone = 'Asia/Kolkata') {
	const url = 'http://localhost/settings';
	const event = { locals: { user }, url: new URL(url), request: new Request(url) } as never;
	return ((await withTimeZone(zone, () => load(event))) as unknown as { backup: { last: string | null; failed: string | null } }).backup;
}
/** The newest copy, as if made at `iso`. */
const madeAt = (iso: string) => fs.utimesSync(path.join(backupsDir(file), listBackups(file).at(-1)!), new Date(iso), new Date(iso));

beforeAll(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:30:00Z') });
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
	const { db } = getDb();
	alice = await createAdmin(db, { username: 'alice', displayName: 'Alice', password: 'alice-password-123' });
	bob = await createMember(db, { username: 'bob', displayName: 'Bob', tempPassword: 'bob-password-1234' });
});
afterAll(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	getDb().sqlite.close();
	fs.rmSync(dir, { recursive: true, force: true });
});

describe('Settings, Your data: the last backup', () => {
	it('is none before the first', async () => {
		expect(await told()).toEqual({ last: null, failed: null });
	});

	it('is said in the viewer’s own day and time, to every member', async () => {
		await lookForBackup(getDb().sqlite, file, { day: '2026-12-24' });
		madeAt('2026-12-24T03:42:00Z');
		expect(await told()).toEqual({ last: 'Today, 9:12 AM', failed: null });
		expect(await told(bob)).toEqual({ last: 'Today, 9:12 AM', failed: null });
		expect((await told(alice, 'America/New_York')).last).toBe('Yesterday, 10:42 PM');
		// Made on a UTC server's 23rd, already the 24th in India.
		madeAt('2026-12-23T18:35:00Z');
		expect((await told()).last).toBe('Today, 12:05 AM');
		madeAt('2026-12-20T06:30:00Z');
		expect((await told()).last).toBe('20 Dec 2026, 12:00 PM');
	});

	it.each([
		['ENOSPC', "Today's backup failed. There isn't enough disk space. Miserly will keep trying."],
		['EACCES', "Today's backup failed. Miserly can't write to the backups folder. Miserly will keep trying."],
		['SQLITE_CORRUPT', "Today's backup failed. The backup was damaged, so it wasn't kept. Miserly will keep trying."],
		['SQLITE_IOERR', "Today's backup failed. Miserly will keep trying."]
	])('stays, with what went wrong today beside it (%s), until one is made', async (code, words) => {
		madeAt('2026-12-23T03:35:00Z');
		await lookForBackup(getDb().sqlite, file, { day: '2026-12-25', copy: () => Promise.reject(Object.assign(new Error(code), { code })) });
		expect(await told()).toEqual({ last: 'Yesterday, 9:05 AM', failed: words });
		await lookForBackup(getDb().sqlite, file, { day: '2026-12-24' });
		expect((await told()).failed).toBeNull();
	});
});

it('formatMoment crosses a month and a year', () => {
	expect(formatMoment('2026-12-31 23:59', '2027-01-01')).toBe('Yesterday, 11:59 PM');
	expect(formatMoment('2026-12-30 12:00', '2027-01-01')).toBe('30 Dec 2026, 12:00 PM');
});
