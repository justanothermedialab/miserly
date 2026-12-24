/**
 * edit-undo.integration.test.ts: Undo of a changed amount and of Update value (C4 RD10, S3 RD11), through the
 * window's and the phone's own actions. Each case holds the whole ledger to what it was before the save, and
 * the page's patched list to what a reload shows. And what refuses it.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { AuthedUser } from '../src/lib/server/auth/session';

const DB_PATH = path.join(os.tmpdir(), `miserly-edit-undo-${randomUUID()}.db`);
process.env.MISERLY_DB_PATH = DB_PATH;

import { getDb } from '../src/lib/server/db/instance';
import * as schema from '../src/lib/server/db/schema';
import { accountBalance } from '../src/lib/server/db/balances';
import { createAdmin, createMember } from '../src/lib/server/auth/users';
import { createTransaction, deleteTransaction, registerView } from '../src/lib/server/transactions';
import { createTransfer } from '../src/lib/server/transfers';
import { postValuationMark } from '../src/lib/server/marks';
import { recentActivity } from '../src/lib/server/dashboard';
import { actions as account } from '../src/routes/accounts/[id]/+page.server';
import { actions as all } from '../src/routes/transactions/+page.server';
import { withAnswer, withTail } from '../src/lib/register/patch';
import { undoWords, type EditUndo } from '../src/lib/undo-words';
import { boundMoney, DEFAULT_PREFS } from '../src/lib/format-context';

let alice: AuthedUser;
let bob: AuthedUser;
let [bank, other, fund, usd, shared] = ['', '', '', '', ''];
const db = () => getDb().db;
const T = schema.transactions;
const row = (id: string) => db().select().from(T).where(eq(T.id, id)).get()!;
/** Every live row as it is kept, but for when it was last touched. */
const ledger = () => db().select().from(T).all().filter((r) => r.deletedAt === null).map((r) => ({ ...r, updatedAt: '' })).sort((a, b) => (a.id < b.id ? -1 : 1));
const me = () => ({ userId: alice.id });

interface Answer {
	status?: number;
	data?: { errors?: Record<string, string> };
	undo?: EditUndo | null;
	undone?: boolean;
	tail?: { from: string; rows: Awaited<ReturnType<typeof registerView>>['rows'] };
	activity?: Awaited<ReturnType<typeof recentActivity>>;
}
async function post(set: object, name: string, id: string, fields: Record<string, string>, user = alice): Promise<Answer> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	return (set as Record<string, (a: never) => Promise<Answer>>)[name]!({ locals: { user }, params: { id }, request: new Request('http://localhost/', { method: 'POST', body }) } as never);
}
/** A cell of the window's table: the whole row posted, one field changed. */
async function cell(txId: string, change: Record<string, string>, extra: Record<string, string> = {}) {
	const r = row(txId);
	const v = (await registerView(getDb(), alice.id, r.accountId)).rows.find((x) => x.id === txId)!;
	const paise = r.amountPaise;
	return post(account, 'editTx', r.accountId, {
		txId, expectedUpdatedAt: r.updatedAt, date: r.date, payee: v.payeeName ?? '', category: v.categoryId ?? '', notes: r.notes ?? '',
		outflow: paise < 0 ? (-paise / 100).toFixed(2) : '', inflow: paise > 0 ? (paise / 100).toFixed(2) : '', ...change, ...extra
	});
}
const phone = (txId: string, change: Record<string, string>) => post(all, 'saveTx', '', { txId, expectedUpdatedAt: row(txId).updatedAt, ...change });
const undo = (a: Answer, id = bank, user = alice, extra: Record<string, string> = {}) => post(account, 'undoEdit', id, { token: a.undo!.token, ...extra }, user);

beforeAll(async () => {
	const a = await createAdmin(db(), { username: 'alice', displayName: 'Alice', password: 'alice-password-123' });
	const b = await createMember(db(), { username: 'bob', displayName: 'Bob', tempPassword: 'bob-temp-pass-123' });
	[alice, bob] = [{ id: a.id, username: 'alice', role: 'admin' } as AuthedUser, { id: b.id, username: 'bob', role: 'member' } as AuthedUser];
});
beforeEach(() => {
	[bank, other, fund, usd, shared] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
	const base = { ownerId: alice.id, currency: 'INR', openingPaise: 50_000_00, openingDate: '2024-01-01' };
	const n = randomUUID().slice(0, 6);
	db().insert(schema.accounts).values([
		{ ...base, id: bank, name: `HDFC ${n}`, type: 'bank' },
		{ ...base, id: other, name: `SBI ${n}`, type: 'bank' },
		{ ...base, id: fund, name: `Fund ${n}`, type: 'mutualFunds' },
		{ ...base, id: usd, name: `Wise ${n}`, type: 'bank', currency: 'USD' },
		{ ...base, id: shared, name: `Joint ${n}`, type: 'bank' }
	]).run();
	db().insert(schema.accountMembers).values({ accountId: shared, userId: bob.id }).run();
});
afterAll(() => {
	getDb().sqlite.close();
	for (const suffix of ['', '-wal', '-shm']) fs.rmSync(DB_PATH + suffix, { force: true });
});

const spend = (accountId: string, date: string, paise: number, payeeName: string | null = 'Swiggy') => createTransaction(getDb(), me(), { accountId, date, amountPaise: paise, payeeName });
const put = (toId: string, date: string, paise: number) => createTransfer(getDb(), me(), { fromId: bank, toId, amountPaise: paise, date });
const mark = (date: string, target: number) => postValuationMark(getDb(), me(), { accountId: fund, targetPaise: target, date });

describe('everything is as it was', () => {
	it('an amount in the window; the answer patches both lists to what a reload shows', async () => {
		const { id } = await spend(bank, '2025-03-01', -450_00);
		await spend(bank, '2025-03-01', -20_00);
		const [was, listed, fed] = [ledger(), (await registerView(getDb(), alice.id, bank)).rows, await recentActivity(getDb(), alice.id, 500)];
		const saved = await cell(id, { outflow: '540' });
		expect(saved.undo).toMatchObject({ kind: 'amount', was: -450_00, now: -540_00, only: true });
		const back = await undo(saved);
		expect(back.undone).toBe(true);
		expect(ledger()).toEqual(was);
		const now = (await registerView(getDb(), alice.id, bank)).rows;
		expect(withTail(listed, back.tail!)).toEqual(now);

		const again = await undo(await cell(id, { outflow: '541' }), bank, alice, { view: 'all' });
		expect(withAnswer(fed, again.activity!)).toEqual(await recentActivity(getDb(), alice.id, 500));
	});
	it('money out typed as money in', async () => {
		const { id } = await spend(bank, '2025-03-01', -450_00);
		const was = ledger();
		await undo(await cell(id, { outflow: '', inflow: '450' }));
		expect(ledger()).toEqual(was);
	});
	it('both halves of a transfer, and the rate of one between currencies', async () => {
		const same = await put(other, '2025-03-02', 1_000_00);
		const rate = await createTransfer(getDb(), me(), { fromId: usd, toId: bank, amountPaise: 100_00, toAmountPaise: 8_437_00, date: '2025-03-02' });
		const was = ledger();
		await undo(await cell(same.toTxId, { inflow: '900' }), other);
		await undo(await cell(rate.fromTxId, { outflow: '90' }), usd);
		expect(ledger()).toEqual(was);
	});
	it('money put into a fund, with the value updates after it', async () => {
		const t = await put(fund, '2025-03-02', 1_000_00);
		await mark('2025-04-01', 60_000_00);
		const was = ledger();
		const saved = await cell(t.fromTxId, { outflow: '3000' });
		expect(ledger()).not.toEqual(was);
		await undo(saved);
		expect(ledger()).toEqual(was);
	});
	it("a value update's value, and one just added", async () => {
		const m = await mark('2025-04-01', 60_000_00);
		await mark('2025-05-01', 61_000_00);
		const was = ledger();
		const edited = await post(account, 'editMark', fund, { markId: m.id!, expectedUpdatedAt: row(m.id!).updatedAt, target: '70000' });
		expect(edited.undo).toMatchObject({ kind: 'value', was: 60_000_00, now: 70_000_00, only: true });
		expect((await undo(edited, fund)).undone).toBe(true);
		expect(ledger()).toEqual(was);

		const added = await post(account, 'mark', fund, { target: '65000', date: '2025-04-15' });
		expect(added.undo).toMatchObject({ kind: 'value', was: null, now: 65_000_00 });
		await undo(added, fund);
		expect(ledger()).toEqual(was);
		expect(accountBalance(getDb().sqlite, fund)).toBe(61_000_00);
	});
	it('a date changed with it: the row goes back to its own place in the day, which decides the value', async () => {
		const m = await mark('2025-04-01', 60_000_00);
		await put(fund, '2025-04-01', 5_000_00); // After the value update that day: 65,000.
		const was = ledger();
		expect(accountBalance(getDb().sqlite, fund)).toBe(65_000_00);
		const saved = await post(account, 'editMark', fund, { markId: m.id!, expectedUpdatedAt: row(m.id!).updatedAt, target: '62000', date: '2025-03-20' });
		expect(saved.undo!.only).toBe(false);
		await undo(saved, fund);
		expect(accountBalance(getDb().sqlite, fund)).toBe(65_000_00);
		expect(ledger()).toEqual(was);
	});
	it('the phone: an amount with a payee, a transfer made, one undone, a move, a note', async () => {
		const { id } = await spend(bank, '2025-03-01', -450_00);
		const t = await put(other, '2025-03-02', 1_000_00);
		const was = ledger();
		const changes: [string, Record<string, string>][] = [
			[id, { amountPaise: '-54000', payee: 'Zepto', notes: 'late' }],
			[id, { amountPaise: '-54000', otherId: other }],
			[t.fromTxId, { amountPaise: '-54000', payee: 'Zepto' }],
			[t.fromTxId, { amountPaise: '-54000', otherId: fund }],
			[id, { amountPaise: '-54000', accountId: other, date: '2025-02-01' }]
		];
		for (const [tx, change] of changes) {
			const saved = await phone(tx, change);
			expect(saved.undo, JSON.stringify(change)).toBeTruthy();
			expect(ledger()).not.toEqual(was);
			expect((await undo(saved)).undone).toBe(true);
			expect(ledger(), JSON.stringify(change)).toEqual(was);
		}
	});
	it('a note written meanwhile stays', async () => {
		const { id } = await spend(bank, '2025-03-01', -450_00);
		const saved = await cell(id, { outflow: '540' });
		await cell(id, { notes: 'dinner' });
		await undo(saved);
		expect(row(id)).toMatchObject({ amountPaise: -450_00, notes: 'dinner' });
	});
});

describe('offered only for a figure', () => {
	it('not for a note, a payee, or a value update’s date', async () => {
		const { id } = await spend(bank, '2025-03-01', -450_00);
		const m = await mark('2025-04-01', 60_000_00);
		expect((await cell(id, { notes: 'x' })).undo).toBeNull();
		expect((await phone(id, { payee: 'Zepto' })).undo).toBeNull();
		expect((await post(account, 'editMark', fund, { markId: m.id!, expectedUpdatedAt: row(m.id!).updatedAt, target: '60000', date: '2025-04-02' })).undo).toBeNull();
	});
	it('not when it let go of the half of someone who left', async () => {
		const gone = await createMember(db(), { username: `c${randomUUID().slice(0, 6)}`, displayName: 'Carol', tempPassword: 'carol-temp-pass-1' });
		db().insert(schema.accounts).values({ id: `carol-${bank}`, ownerId: gone.id, name: 'Carols', type: 'bank', currency: 'INR', openingPaise: 0, openingDate: null }).run();
		const t = await put(other, '2025-03-02', 1_000_00);
		db().update(T).set({ accountId: `carol-${bank}` }).where(eq(T.id, t.toTxId)).run();
		db().update(schema.users).set({ deletedAt: new Date().toISOString() }).where(eq(schema.users.id, gone.id)).run();
		const saved = await phone(t.fromTxId, { amountPaise: '-90000' });
		expect(row(t.fromTxId)).toMatchObject({ amountPaise: -900_00, transferPartnerId: null });
		expect(saved.undo).toBeNull();
	});
});

describe('refused, and nothing changes', () => {
	const why = (a: Answer) => a.data?.errors?._;
	it('once the amount was changed again, the row deleted, or its account closed', async () => {
		const { id } = await spend(bank, '2025-03-01', -450_00);
		const first = await cell(id, { outflow: '540' });
		const second = await cell(id, { outflow: '541' });
		expect(why(await undo(first))).toBe('It was changed again since');
		expect(row(id).amountPaise).toBe(-541_00);
		db().update(schema.accounts).set({ status: 'closed' }).where(eq(schema.accounts.id, bank)).run();
		expect(why(await undo(second))).toContain('closed');
		db().update(schema.accounts).set({ status: 'open' }).where(eq(schema.accounts.id, bank)).run();
		await deleteTransaction(getDb(), me(), id, row(id).updatedAt);
		expect(why(await undo(second))).toBe('It was changed again since');
		expect(row(id)).toMatchObject({ amountPaise: -541_00 });
		expect(row(id).deletedAt).not.toBeNull();
	});
	it('a second time', async () => {
		const { id } = await spend(bank, '2025-03-01', -450_00);
		const saved = await cell(id, { outflow: '540' });
		await undo(saved);
		expect(why(await undo(saved))).toBe('This can no longer be undone');
	});
	it("one person's change by another, and one's own once the account is no longer shared (P0)", async () => {
		const { id } = await spend(shared, '2025-03-01', -450_00);
		const alices = await cell(id, { outflow: '540' });
		expect(why(await undo(alices, shared, bob))).toBe('This can no longer be undone');
		const bobs = await post(all, 'saveTx', '', { txId: id, expectedUpdatedAt: row(id).updatedAt, amountPaise: '-60000' }, bob);
		db().delete(schema.accountMembers).where(eq(schema.accountMembers.accountId, shared)).run();
		await expect(undo(bobs, shared, bob)).rejects.toMatchObject({ status: 404 });
		expect(row(id).amountPaise).toBe(-600_00);
	});
});

describe('the words', () => {
	const m = boundMoney(DEFAULT_PREFS);
	const u = (o: Partial<EditUndo>): EditUndo => ({ token: 't', kind: 'amount', was: -450_00, now: -540_00, only: true, ...o });
	it.each([
		[u({}), 'Swiggy', 'Swiggy changed from ₹450.00 to ₹540.00', 'Swiggy is back to ₹450.00'],
		[u({}), '', 'The amount changed from ₹450.00 to ₹540.00', 'The amount is back to ₹450.00'],
		[u({ only: false }), 'Swiggy', 'Saved Swiggy, ₹540.00', 'Swiggy is back as it was'],
		[u({ kind: 'value', was: 4_00_000_00, now: 5_00_000_00 }), 'Fund', "Fund's value changed from ₹4,00,000.00 to ₹5,00,000.00", "Fund's value is back to ₹4,00,000.00"],
		[u({ kind: 'value', was: null, now: -5_00_000_00 }), 'Home loan', 'Home loan updated to ₹5,00,000.00', 'Home loan is back as it was']
	])('%#', (e, name, said, done) => expect(undoWords(e, name, m, 'INR')).toEqual({ said, done }));
	it('money out that became money in says which is which', () => {
		expect(undoWords(u({ now: 450_00 }), 'Swiggy', m, 'INR').said).toMatch(/from [−-]₹450\.00 to \+₹450\.00/u);
	});
});
