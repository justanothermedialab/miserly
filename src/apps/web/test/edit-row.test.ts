/**
 * edit-row.test.ts: the phone's form saves every changed field of a row together, or none of them, and
 * says what can change on each kind of row (phone-edit.ts) as the server would answer it.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDb, type Db } from '../src/lib/server/db/client';
import { allStatements } from '../src/lib/server/db/migrate';
import * as schema from '../src/lib/server/db/schema';
import { accountBalance } from '../src/lib/server/db/balances';
import { rowForEdit, saveRow } from '../src/lib/server/edit-row';
import { AccountNotFoundError, StaleEditError, TransferEditError, duplicateTransaction, deleteTransaction } from '../src/lib/server/transactions';
import { postValuationMark } from '../src/lib/server/marks';
import { editRules, type RowChange } from '../src/lib/phone-edit';

let handle: Db | undefined;
afterEach(() => {
	handle?.sqlite.close();
	handle = undefined;
});

let seq = 0;
function seed(): Db {
	const h = createDb(':memory:');
	handle = h;
	for (const stmt of allStatements()) h.sqlite.exec(stmt);
	h.db.insert(schema.users).values([
		{ id: 'alice', username: 'alice', displayName: 'Alice', role: 'admin' },
		{ id: 'bob', username: 'bob', displayName: 'Bob', role: 'member' }
	]).run();
	h.db.insert(schema.categoryGroups).values({ id: 'g', name: 'Food', kind: 'spending' }).run();
	h.db.insert(schema.categories).values([{ id: 'c', groupId: 'g', name: 'Groceries' }, { id: 'c2', groupId: 'g', name: 'Eating out' }]).run();
	for (const [id, type, currency, ownerId] of [['hdfc', 'bank', 'INR', 'alice'], ['sbi', 'bank', 'INR', 'alice'], ['mf', 'mutualFunds', 'INR', 'alice'], ['usd', 'bank', 'USD', 'alice'], ['bobs', 'bank', 'INR', 'bob']] as const) {
		h.db.insert(schema.accounts).values({ id, ownerId, name: id, type, currency, openingPaise: 0, openingDate: '2026-01-01' }).run();
	}
	return h;
}
type Tx = Partial<typeof schema.transactions.$inferInsert>;
function tx(h: Db, id: string, accountId: string, amountPaise: number, more: Tx = {}) {
	h.db.insert(schema.transactions).values({ id, accountId, date: '2026-10-10', sequence: seq++, amountPaise, enteredBy: 'alice', kind: 'ordinary', ...more }).run();
}
function pair(h: Db, a: string, from: string, b: string, to: string, paise: number, more: Tx = {}, toMore: Tx = {}) {
	tx(h, a, from, -paise, more);
	tx(h, b, to, paise, { ...more, ...toMore });
	h.db.update(schema.transactions).set({ transferPartnerId: b }).where(eq(schema.transactions.id, a)).run();
	h.db.update(schema.transactions).set({ transferPartnerId: a }).where(eq(schema.transactions.id, b)).run();
}
const row = (h: Db, id: string) => h.db.select().from(schema.transactions).where(eq(schema.transactions.id, id)).get()!;
const save = (h: Db, id: string, change: RowChange, who = 'alice') => saveRow(h, { userId: who }, id, change, row(h, id).updatedAt);
const close = (h: Db, id: string) => h.db.update(schema.accounts).set({ status: 'closed' }).where(eq(schema.accounts.id, id)).run();

describe('saveRow', () => {
	it('saves an account, a payee turned transfer, an amount, a date and a note in one go', async () => {
		const h = seed();
		tx(h, 's', 'hdfc', -500_00, { categoryId: 'c' });
		await save(h, 's', { accountId: 'sbi', otherId: 'mf', amountPaise: -700_00, date: '2026-10-12', notes: 'SIP', categoryId: 'c2' });
		const s = row(h, 's');
		expect([s.accountId, s.amountPaise, s.date, s.notes, s.categoryId]).toEqual(['sbi', -700_00, '2026-10-12', 'SIP', 'c2']);
		const other = row(h, s.transferPartnerId!);
		expect([other.accountId, other.amountPaise, other.date, other.notes, other.categoryId]).toEqual(['mf', 700_00, '2026-10-12', 'SIP', null]);
		expect([accountBalance(h.sqlite, 'hdfc'), accountBalance(h.sqlite, 'sbi'), accountBalance(h.sqlite, 'mf')]).toEqual([0, -700_00, 700_00]);
	});

	it('a transfer made an ordinary row keeps the rest that was typed', async () => {
		const h = seed();
		pair(h, 'a', 'hdfc', 'b', 'sbi', 100_00);
		await save(h, 'a', { payee: 'Swiggy', amountPaise: -120_00, categoryId: 'c2' });
		expect(row(h, 'b').deletedAt).not.toBeNull();
		expect(await rowForEdit(h, 'alice', 'a')).toMatchObject({ payeeName: 'Swiggy', amountPaise: -120_00, categoryId: 'c2', transfer: null });
		expect(accountBalance(h.sqlite, 'sbi')).toBe(0);
	});

	it('keeps nothing when a later part is refused', async () => {
		const h = seed();
		tx(h, 's', 'hdfc', -500_00, { categoryId: 'c' });
		const before = row(h, 's');
		await expect(save(h, 's', { accountId: 'sbi', otherId: 'mf', amountPaise: -1_00, categoryId: 'nope' })).rejects.toThrow('Choose an existing category');
		expect(row(h, 's')).toEqual(before);
		expect(h.db.select().from(schema.transactions).all()).toHaveLength(1);
		expect(h.sqlite.inTransaction).toBe(false);
		await save(h, 's', { notes: 'still works' });
		expect(row(h, 's').notes).toBe('still works');
	});

	it('lets no other request in between', async () => {
		const h = seed();
		tx(h, 's', 'hdfc', -500_00);
		let between = false;
		const token = row(h, 's').updatedAt;
		const t = setImmediate(() => (between = true));
		await saveRow(h, { userId: 'alice' }, 's', { accountId: 'sbi', otherId: 'mf', date: '2026-10-11', payee: undefined }, token);
		expect(between).toBe(false);
		clearImmediate(t);
	});

	it('refuses a row someone changed first, a value update, and a row that is not theirs to see (P0)', async () => {
		const h = seed();
		tx(h, 's', 'hdfc', -500_00);
		await expect(saveRow(h, { userId: 'alice' }, 's', { notes: 'x' }, 'stale')).rejects.toBeInstanceOf(StaleEditError);
		const m = await postValuationMark(h, { userId: 'alice' }, { accountId: 'mf', targetPaise: 5_00, date: '2026-10-11' });
		await expect(save(h, (m as { id: string }).id, { notes: 'x' })).rejects.toBeInstanceOf(TransferEditError);
		await expect(rowForEdit(h, 'bob', 's')).rejects.toBeInstanceOf(AccountNotFoundError);
		await expect(rowForEdit(h, 'bob', 'no-such-row')).rejects.toBeInstanceOf(AccountNotFoundError);
		await expect(save(h, 's', { notes: 'x' }, 'bob')).rejects.toBeInstanceOf(AccountNotFoundError);
	});
});

describe('what can change', () => {
	const rules = async (h: Db, id: string, who = 'alice') => editRules(await rowForEdit(h, who, id));

	it('an ordinary row and a transfer between own accounts: everything', async () => {
		const h = seed();
		tx(h, 's', 'hdfc', -1_00);
		expect(Object.values(await rules(h, 's')).every((x) => x === true || x === null)).toBe(true);
		pair(h, 'a', 'hdfc', 'b', 'sbi', 1_00);
		expect(await rules(h, 'a')).toMatchObject({ payee: true, category: false, remove: true });
		pair(h, 'x', 'hdfc', 'y', 'mf', 1_00);
		expect(await rules(h, 'y')).toMatchObject({ category: true });
	});

	it('between currencies: this amount, never its sign or the other account', async () => {
		const h = seed();
		pair(h, 'a', 'hdfc', 'b', 'usd', 83_60, { fxRateScaled: 11962, fxScale: 6 }, { amountPaise: 1_00 });
		expect(await rowForEdit(h, 'alice', 'a')).toMatchObject({ transfer: { currency: 'USD', amountPaise: 1_00 } });
		expect(await rules(h, 'a')).toMatchObject({ amount: true, sign: false, payee: false, account: true });
	});

	it('a closed account: an ordinary row’s category, and nothing of a transfer on either side', async () => {
		const h = seed();
		tx(h, 's', 'sbi', -1_00);
		pair(h, 'a', 'hdfc', 'b', 'sbi', 1_00);
		close(h, 'sbi');
		expect(await rules(h, 's')).toMatchObject({ category: true, notes: false, duplicate: false, remove: false });
		await save(h, 's', { categoryId: 'c' });
		expect(row(h, 's').categoryId).toBe('c');
		for (const id of ['a', 'b']) {
			expect(await rules(h, id)).toMatchObject({ category: false, notes: false, remove: false });
			await expect(save(h, id, { notes: 'x' })).rejects.toThrow(/closed/);
		}
	});

	it('the other half out of sight: its notes, and who moved it, never the account', async () => {
		const h = seed();
		h.db.insert(schema.accountMembers).values({ accountId: 'hdfc', userId: 'bob', validFrom: '0001-01-01' } as never).run();
		pair(h, 'a', 'bobs', 'b', 'hdfc', 38_000_00, { enteredBy: 'bob' });
		const r = await rowForEdit(h, 'alice', 'b');
		expect(r).toMatchObject({ enteredBy: 'Bob', transfer: { state: 'hidden', name: 'Bob', accountId: null } });
		expect(JSON.stringify(r)).not.toContain('bobs');
		expect(editRules(r)).toMatchObject({ notes: true, amount: false, remove: false, duplicate: false });
		await save(h, 'b', { notes: 'share' });
		await expect(save(h, 'b', { amountPaise: 1_00 })).rejects.toBeInstanceOf(TransferEditError);
		await expect(duplicateTransaction(h, { userId: 'alice' }, 'b')).rejects.toBeInstanceOf(TransferEditError);
		await expect(deleteTransaction(h, { userId: 'alice' }, 'b', row(h, 'b').updatedAt)).rejects.toBeInstanceOf(TransferEditError);
	});

	it('its owner gone from the group: this half alone', async () => {
		const h = seed();
		pair(h, 'a', 'bobs', 'b', 'hdfc', 100_00, { enteredBy: 'bob' });
		h.db.update(schema.users).set({ deletedAt: '2026-10-11T00:00:00Z' }).where(eq(schema.users.id, 'bob')).run();
		const r = await rowForEdit(h, 'alice', 'b');
		expect(r.transfer).toMatchObject({ state: 'left', name: 'Bob' });
		expect(editRules(r)).toMatchObject({ amount: true, date: true, remove: true, payee: false, duplicate: false });
		await save(h, 'b', { amountPaise: 90_00, notes: 'less' });
		expect(await rowForEdit(h, 'alice', 'b')).toMatchObject({ amountPaise: 90_00, payeeName: 'Bob (left)', notes: 'less', transfer: null });
	});

	it('a value update: its value, date and notes, with the balance before it', async () => {
		const h = seed();
		tx(h, 'in', 'mf', 100_00, { date: '2026-10-09' });
		await postValuationMark(h, { userId: 'alice' }, { accountId: 'mf', targetPaise: 130_00, date: '2026-10-10' });
		const id = h.db.select().from(schema.transactions).where(eq(schema.transactions.kind, 'valuationMark')).get()!.id;
		const r = await rowForEdit(h, 'alice', id);
		expect(r.mark).toEqual({ targetPaise: 130_00, beforePaise: 100_00 });
		expect(editRules(r)).toMatchObject({ amount: true, date: true, notes: true, remove: true, account: false, duplicate: false });
	});
});
