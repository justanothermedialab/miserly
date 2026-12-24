/**
 * start-date.integration.test.ts: money dated before its account's start date (F1 RD26). It is allowed (C4 RD5); the
 * page says so, and the start moves by its button or by the tick in the Add forms, with every balance as it was.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AuthedUser } from '../src/lib/server/auth/session';

const DB_PATH = path.join(os.tmpdir(), `miserly-start-${randomUUID()}.db`);
process.env.MISERLY_DB_PATH = DB_PATH;

import { getDb } from '../src/lib/server/db/instance';
import * as schema from '../src/lib/server/db/schema';
import { createAdmin, createMember } from '../src/lib/server/auth/users';
import { accountBalance } from '../src/lib/server/db/balances';
import { moveStartToFirstRow, rowsBeforeStart } from '../src/lib/server/accounts';
import { actions as capture } from '../src/routes/capture/+page.server';
import { registerView } from '../src/lib/server/transactions';
import { beforeStartText, nothingYet, startAfter, startNote } from '../src/lib/start-date';

let alice: AuthedUser;
let bob: AuthedUser;
const [bank, fund, none] = [randomUUID(), randomUUID(), randomUUID()];
const start = (id: string) => getDb().db.select().from(schema.accounts).all().find((a) => a.id === id)!.openingDate;
const add = (fields: Record<string, string>) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	return (capture.addTransaction as (arg: never) => Promise<{ added?: boolean }>)({ locals: { user: alice }, request: new Request('http://localhost/', { method: 'POST', body }) } as never);
};

beforeAll(async () => {
	const { db } = getDb();
	const a = await createAdmin(db, { username: 'alice', displayName: 'Alice', password: 'alice-password-123' });
	const b = await createMember(db, { username: 'bob', displayName: 'Bob', tempPassword: 'bob-temp-pass-123' });
	[alice, bob] = [{ id: a.id, username: 'alice', role: 'admin' } as AuthedUser, { id: b.id, username: 'bob', role: 'member' } as AuthedUser];
	const base = { ownerId: a.id, currency: 'INR', openingDate: '2024-04-01', openingPaise: 1_000_00 };
	db.insert(schema.accounts)
		.values([
			{ ...base, id: bank, name: 'HDFC', type: 'bank' },
			{ ...base, id: fund, name: 'Fund', type: 'mutual_fund' },
			{ ...base, id: none, name: 'Cash', type: 'bank', openingPaise: 0, openingDate: null }
		])
		.run();
	db.insert(schema.accountMembers).values({ accountId: bank, userId: b.id }).run();
	db.insert(schema.accountHolderPeriods).values({ accountId: bank, userId: b.id, fromDate: '2024-06-01', toDate: null }).run();
});
afterAll(() => {
	getDb().sqlite.close();
	for (const suffix of ['', '-wal', '-shm']) fs.rmSync(DB_PATH + suffix, { force: true });
});

describe('an account with no transactions to show', () => {
	it('is empty for its owner only when it opened with nothing; a member who joined later has a balance (B5)', async () => {
		const see = async (who: AuthedUser, id: string) => nothingYet(await registerView(getDb(), who.id, id));
		expect(await see(alice, none)).toBe(true);
		expect(await see(alice, bank)).toBe(false);
		const bobs = await registerView(getDb(), bob.id, bank);
		expect([bobs.rows.length, bobs.account.openingPaise, bobs.access.joined?.balancePaise]).toEqual([0, 0, 1_000_00]);
		expect(nothingYet(bobs)).toBe(false);
	});
});

describe('money dated before the start', () => {
	it('is saved, counted and pointed out; the start stays until it is moved', async () => {
		expect((await add({ account: bank, date: '2024-03-12', payee: 'Zepto', outflow: '100', inflow: '' })).added).toBe(true);
		expect(start(bank)).toBe('2024-04-01');
		expect(rowsBeforeStart(getDb(), bank)).toEqual({ count: 1, first: '2024-03-12', start: '2024-04-01' });
		expect(accountBalance(getDb().sqlite, bank)).toBe(900_00);
	});
	it('a member who joined later can’t move it; its owner can, and no balance changes', async () => {
		expect(await moveStartToFirstRow(getDb(), bob.id, bank)).toBeNull();
		expect(start(bank)).toBe('2024-04-01');
		expect(await moveStartToFirstRow(getDb(), alice.id, bank)).toBe('2024-03-12');
		expect(rowsBeforeStart(getDb(), bank)).toBeNull();
		expect(accountBalance(getDb().sqlite, bank)).toBe(900_00);
	});
	it('the tick in Add moves both accounts of a transfer', async () => {
		expect((await add({ account: bank, date: '2024-02-01', payee: 'Transfer → Fund', transferAccountId: fund, outflow: '50', inflow: '', moveStart: '1' })).added).toBe(true);
		expect([start(bank), start(fund)]).toEqual(['2024-02-01', '2024-02-01']);
	});
	it('an account that opened with nothing has no start to move', async () => {
		expect((await add({ account: none, date: '2020-01-01', payee: 'Zepto', outflow: '5', inflow: '', moveStart: '1' })).added).toBe(true);
		expect([start(none), rowsBeforeStart(getDb(), none)]).toEqual([null, null]);
	});
	it('is said in plain words', () => {
		const [h, f] = [{ label: 'HDFC', openingDate: '2024-04-01' }, { label: 'Fund', openingDate: '2024-05-01' }];
		expect(startNote('2024-04-01', startAfter('2024-04-01', [h, undefined]))).toBeNull();
		expect(startNote('2024-03-12', startAfter('2024-03-12', [h, { label: 'Cash', openingDate: null }]))).toEqual({ text: "HDFC starts on 1 Apr 2024. This won't show in net worth before then.", move: 'Change start date to 12 Mar 2024' });
		expect(startNote('2024-03-12', startAfter('2024-03-12', [h, f]))!.move).toBe('Change both start dates to 12 Mar 2024');
		expect(beforeStartText({ count: 2, start: '2024-04-01' })).toContain('2 transactions are older than');
	});
});
