/**
 * plain-refusals.integration.test.ts: a date or an amount that can't be saved is refused for what is wrong
 * with it (B2): 30 February is no date, not a missing one, and a huge amount is too large, not too small.
 * And a mistyped year ("0026", "2206") is questioned wherever a date is typed (B3).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AuthedUser } from '../src/lib/server/auth/session';

const DB_PATH = path.join(os.tmpdir(), `miserly-refusals-${randomUUID()}.db`);
process.env.MISERLY_DB_PATH = DB_PATH;

import { getDb } from '../src/lib/server/db/instance';
import * as schema from '../src/lib/server/db/schema';
import { createAdmin } from '../src/lib/server/auth/users';
import { actions as accounts } from '../src/routes/accounts/+page.server';
import { actions as account } from '../src/routes/accounts/[id]/+page.server';
import { actions as capture } from '../src/routes/capture/+page.server';
import { actions as all } from '../src/routes/transactions/+page.server';
import { yearProblem } from '../src/lib/dates';

let alice: AuthedUser;
const [bank, other, fund] = [randomUUID(), randomUUID(), randomUUID()];
const HUGE = '99999999999999999';

/** What an action answered: its field errors, or null when it saved. */
async function post(set: object, name: string, fields: Record<string, string>, id = ''): Promise<Record<string, string> | null> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	const act = (set as Record<string, (arg: never) => Promise<{ data?: { errors?: Record<string, string> } }>>)[name]!;
	const r = await act({ locals: { user: alice }, params: { id }, request: new Request('http://localhost/', { method: 'POST', body }) } as never);
	return r.data?.errors ?? null;
}

beforeAll(async () => {
	const { db } = getDb();
	const a = await createAdmin(db, { username: 'alice', displayName: 'Alice', password: 'alice-password-123' });
	alice = { id: a.id, username: 'alice', role: 'admin' } as AuthedUser;
	const base = { ownerId: a.id, currency: 'INR', openingDate: '2024-04-01', openingPaise: 1_000_00 };
	db.insert(schema.accounts)
		.values([
			{ ...base, id: bank, name: 'HDFC', type: 'bank' },
			{ ...base, id: other, name: 'SBI', type: 'bank' },
			{ ...base, id: fund, name: 'Fund', type: 'mutualFunds' }
		])
		.run();
});
afterAll(() => {
	getDb().sqlite.close();
	for (const suffix of ['', '-wal', '-shm']) fs.rmSync(DB_PATH + suffix, { force: true });
});

describe('30 February', () => {
	it('is not a valid date, wherever a start date is typed', async () => {
		const wrong = { openingDate: 'Enter a valid date' };
		expect(await post(accounts, 'create', { type: 'bank', name: 'New', opening: '500', openingDate: '2026-02-30' })).toEqual(wrong);
		expect(await post(accounts, 'create', { type: 'mutualFunds', name: 'New fund', invested: '500', openingDate: '2026-02-30' })).toEqual(wrong);
		expect(await post(account, 'setOpening', { opening: '500', openingDate: '2026-02-30' }, bank)).toEqual(wrong);
		expect(await post(account, 'editAccount', { name: 'HDFC', opening: '500', openingDate: '2026-02-30' }, bank)).toEqual(wrong);
	});
	it('and a start date left out is still asked for', async () => {
		expect((await post(accounts, 'create', { type: 'bank', name: 'New', opening: '500' }))!.openingDate).toContain('required');
		expect((await post(account, 'setOpening', { opening: '500' }, bank))!.openingDate).toContain('required');
	});
});

describe('an amount past what can be kept', () => {
	it('is too large, in every form that takes one', async () => {
		const large = 'Amount is too large';
		const row = { date: '2026-01-05', payee: '', inflow: '' };
		expect(await post(account, 'addTransaction', { ...row, outflow: HUGE }, bank)).toMatchObject({ outflow: large });
		expect(await post(capture, 'addTransaction', { ...row, account: bank, outflow: HUGE })).toMatchObject({ outflow: large });
		expect(await post(capture, 'addTransfer', { from: bank, to: other, date: '2026-01-05', amount: HUGE })).toEqual({ amount: large });
		expect(await post(account, 'mark', { target: HUGE, date: '2026-01-05' }, fund)).toEqual({ target: large });
		expect(await post(accounts, 'create', { type: 'bank', name: 'New', opening: HUGE, openingDate: '2026-01-01' })).toEqual({ opening: large });
		expect(await post(accounts, 'create', { type: 'creditCard', name: 'Card', outstanding: HUGE, openingDate: '2026-01-01' })).toEqual({ outstanding: large });
	});
	it('and zero is still zero', async () => {
		expect(await post(account, 'addTransaction', { date: '2026-01-05', payee: '', inflow: '', outflow: '0' }, bank)).toMatchObject({ outflow: 'Amount must be greater than zero' });
		expect(await post(capture, 'addTransfer', { from: bank, to: other, date: '2026-01-05', amount: '0' })).toEqual({ amount: 'Enter a positive amount' });
		expect(await post(account, 'mark', { target: 'abc', date: '2026-01-05' }, fund)).toEqual({ target: 'Enter a value like 500000' });
	});
});

describe('a mistyped year', () => {
	it.each(['0026', '1026', '1899', '2206'])('%s is questioned in every form', async (y) => {
		const [day, say] = [`${y}-08-06`, `Check the year: ${y}`];
		const row = { date: day, payee: '', inflow: '', outflow: '5' };
		expect(await post(account, 'addTransaction', row, bank)).toEqual({ date: say });
		expect(await post(capture, 'addTransaction', { ...row, account: bank })).toEqual({ date: say });
		expect(await post(capture, 'addTransfer', { from: bank, to: other, date: day, amount: '5' })).toEqual({ date: say });
		expect(await post(account, 'mark', { target: '2000', date: day }, fund)).toEqual({ date: say });
		expect(await post(all, 'saveTx', { txId: 'any', date: day })).toEqual({ date: say });
		expect(await post(accounts, 'create', { type: 'bank', name: 'New', opening: '500', openingDate: day })).toEqual({ openingDate: say });
		expect(await post(account, 'setOpening', { opening: '500', openingDate: day }, bank)).toEqual({ openingDate: say });
		expect(await post(account, 'editAccount', { name: 'HDFC', opening: '500', openingDate: day }, bank)).toEqual({ openingDate: say });
		expect(getDb().sqlite.prepare('SELECT COUNT(*) AS n FROM transactions').get()).toEqual({ n: 0 });
	});
	it('an old house and a payment years ahead are not', () => {
		expect(yearProblem('1900-01-01', '2026-12-23')).toBeNull();
		expect(yearProblem('1965-04-01', '2026-12-23')).toBeNull();
		expect(yearProblem('2036-12-31', '2026-12-23')).toBeNull();
		expect(yearProblem('2037-01-01', '2026-12-23')).toBe('Check the year: 2037');
	});
	it('a row that already has such a date can still be changed; only a new date is questioned', async () => {
		const { db } = getDb();
		const at = new Date().toISOString();
		const old = { sequence: 0, amountPaise: -500, enteredBy: alice.id, createdAt: at, updatedAt: at };
		db.insert(schema.transactions).values([{ ...old, id: 'old', accountId: bank, date: '0026-08-06' }, { ...old, id: 'mark', accountId: fund, date: '2206-08-06', kind: 'valuationMark', markTargetPaise: 500_00 }]).run();
		const stamp = (id: string) => db.select().from(schema.transactions).all().find((r) => r.id === id)!.updatedAt;
		const edit = (date: string) => ({ txId: 'old', expectedUpdatedAt: stamp('old'), date, payee: '', category: '', inflow: '', outflow: '7', notes: '' });
		expect(await post(account, 'editTx', edit('0026-08-06'), bank)).toBeNull();
		expect(await post(account, 'editTx', edit('0126-08-06'), bank)).toEqual({ date: 'Check the year: 0126' });
		expect(await post(account, 'editTx', edit('2026-08-06'), bank)).toBeNull();
		const mark = (date: string) => ({ markId: 'mark', expectedUpdatedAt: stamp('mark'), target: '600', date, notes: '' });
		expect(await post(account, 'editMark', mark('2206-08-06'), fund)).toBeNull();
		expect(await post(account, 'editMark', mark('2207-08-06'), fund)).toEqual({ date: 'Check the year: 2207' });
	});
});
