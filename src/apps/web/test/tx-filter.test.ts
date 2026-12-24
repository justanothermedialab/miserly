/**
 * tx-filter.test.ts: the phone's Filter. The server narrows Transactions and the page narrows one
 * account, so the two must keep the same rows; a filter survives its address and its saved form; and a
 * filter never shows a member something they can't see (P0).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb, type Db } from '../src/lib/server/db/client';
import { allStatements } from '../src/lib/server/db/migrate';
import * as schema from '../src/lib/server/db/schema';
import { activityPage } from '../src/lib/server/dashboard';
import { NO_FILTER, filterChips, filterQuery, fromSaved, matchesFilter, narrows, readFilter, sortRows, toSaved, type TxFilter } from '../src/lib/tx-filter';

let h: Db;
const tx = (id: string, accountId: string, date: string, amountPaise: number, o: Partial<typeof schema.transactions.$inferInsert> = {}) => ({ id, accountId, date, sequence: Number(id.replace(/\D/gu, '')), amountPaise, ...o });
beforeEach(() => {
	h = createDb(':memory:');
	for (const s of allStatements()) h.sqlite.exec(s);
	h.db.insert(schema.users).values([{ id: 'alice', username: 'alice', displayName: 'Alice', role: 'admin' }, { id: 'bob', username: 'bob', displayName: 'Bob', role: 'member' }]).run();
	const acc = (id: string, ownerId: string) => ({ id, ownerId, type: 'bank', name: id, currency: 'INR', status: 'open' as const, openingPaise: 0, openingDate: null });
	h.db.insert(schema.accounts).values([acc('main', 'alice'), acc('other', 'alice'), acc('bobs', 'bob')]).run();
	h.db.insert(schema.categoryGroups).values({ id: 'g', name: 'Essentials', kind: 'spending', sortOrder: 0 }).run();
	h.db.insert(schema.categories).values([{ id: 'food', groupId: 'g', name: 'Food' }, { id: 'fuel', groupId: 'g', name: 'Fuel' }]).run();
	h.db.insert(schema.payees).values([{ id: 'zep', displayName: 'Zepto', nameNormalized: 'zepto' }, { id: 'zep2', displayName: 'Zepto Cafe', nameNormalized: 'zepto cafe' }]).run();
	h.db.insert(schema.transactions).values([
		tx('t1', 'main', '2026-01-01', -100, { payeeId: 'zep', categoryId: 'food' }),
		tx('t2', 'main', '2026-01-02', -900, { payeeId: 'zep2', categoryId: 'food' }),
		tx('t3', 'main', '2026-01-03', 500, { payeeId: 'zep' }),
		tx('t4', 'main', '2026-01-04', -200, {}),
		tx('t5', 'main', '2026-01-05', 700, { kind: 'valuationMark', markTargetPaise: 700 }),
		tx('t6', 'main', '2026-01-06', -300, {}),
		tx('t7', 'other', '2026-01-06', 300, {}),
		tx('t8', 'other', '2026-01-07', -50, { payeeId: 'zep', categoryId: 'fuel' }),
		tx('t9', 'bobs', '2026-01-08', -70, { payeeId: 'zep', categoryId: 'fuel' })
	]).run();
	h.sqlite.exec(`UPDATE transactions SET transfer_partner_id = 't7', category_id = 'fuel' WHERE id = 't6'; UPDATE transactions SET transfer_partner_id = 't6' WHERE id = 't7'`);
});
afterEach(() => h.sqlite.close());

const ids = async (f: Partial<TxFilter>, user = 'alice') => {
	const filter = { ...NO_FILTER, ...f };
	const rows = (await activityPage(h, user, { limit: 50, filter })).rows.map((r) => r.id);
	// The button's count is the list's length, whatever the filter.
	expect((await activityPage(h, user, { limit: 0, filter, countOnly: true })).total).toBe(rows.length);
	return rows;
};

describe('Filter on Transactions', () => {
	it('narrows by kind, payee, category, account and dates, all of them together', async () => {
		expect(await ids({})).toEqual(['t8', 't6', 't5', 't4', 't3', 't2', 't1']);
		expect(await ids({ type: 'income' })).toEqual(['t3']);
		expect(await ids({ type: 'expense' })).toEqual(['t8', 't4', 't2', 't1']);
		expect(await ids({ type: 'transfer' })).toEqual(['t6']);
		expect(await ids({ type: 'mark' })).toEqual(['t5']);
		expect(await ids({ type: 'uncategorized' })).toEqual(['t4', 't3']);
		expect(await ids({ payee: 'Zepto' })).toEqual(['t8', 't3', 't1']); // not "Zepto Cafe"
		expect(await ids({ category: 'fuel' })).toEqual(['t8', 't6']);
		expect(await ids({ account: 'other' })).toEqual(['t8', 't6']); // the transfer, from its other side
		expect(await ids({ from: '2026-01-02', to: '2026-01-03' })).toEqual(['t3', 't2']);
		expect(await ids({ payee: 'Zepto', category: 'food', to: '2026-01-31' })).toEqual(['t1']);
	});
	it('pages through a filtered list without losing or repeating a row', async () => {
		const filter = { ...NO_FILTER, type: 'expense' as const };
		const first = await activityPage(h, 'alice', { limit: 3, filter });
		const rest = await activityPage(h, 'alice', { limit: 3, filter, after: first.next });
		expect([...first.rows, ...rest.rows].map((r) => r.id)).toEqual(['t8', 't4', 't2', 't1']);
		expect(rest.next).toBeNull();
	});
	it("never reaches an account the person can't see (P0)", async () => {
		expect(await ids({ account: 'bobs' })).toEqual([]);
		expect(await ids({ payee: 'Zepto' }, 'bob')).toEqual(['t9']);
		expect(await ids({ account: 'main' }, 'bob')).toEqual([]);
	});
	it('keeps the rows the page keeps for one account', async () => {
		const all = h.db.select().from(schema.transactions).all().filter((r) => r.accountId === 'main').reverse();
		const names = new Map([['zep', 'Zepto'], ['zep2', 'Zepto Cafe']]);
		const filters: Partial<TxFilter>[] = [{}, { type: 'income' }, { type: 'expense' }, { type: 'transfer' }, { type: 'mark' }, { type: 'uncategorized' }, { payee: 'Zepto' }, { category: 'fuel' }, { category: 'food', to: '2026-01-01' }, { from: '2026-01-04' }];
		for (const f of filters) {
			const here = all.filter((r) => matchesFilter({ ...NO_FILTER, ...f }, { date: r.date, amountPaise: r.amountPaise, kind: r.kind, transfer: r.transferPartnerId !== null, categoryId: r.categoryId, payeeName: names.get(r.payeeId ?? '') ?? null })).map((r) => r.id);
			expect(here, JSON.stringify(f)).toEqual(await ids({ ...f, account: 'main' }));
		}
	});
});

describe('a filter as text', () => {
	const f: TxFilter = { type: 'expense', payee: 'A & B, "C"', category: 'food', account: 'main', from: '2026-01-01', to: '2026-01-14', sort: 'largest' };
	it('survives its address and its saved form', () => {
		expect(readFilter(new URLSearchParams(filterQuery(f).toString()))).toEqual(f);
		expect(fromSaved(JSON.parse(JSON.stringify(toSaved('x', f))))).toEqual(f);
		expect(filterQuery(NO_FILTER).toString()).toBe('');
	});
	it('leaves out what an address gets wrong', () => {
		expect(readFilter(new URLSearchParams('type=junk&from=2026-02-31&sort=1&to='))).toEqual(NO_FILTER);
	});
	it("opens a filter the window's register saved, which has no payee or order", () => {
		expect(fromSaved({ name: 'x', q: 'zep', category: 'food', type: 'all', from: '', to: '' })).toEqual({ ...NO_FILTER, category: 'food' });
	});
	it('says what is on in chips', () => {
		const names = { category: () => 'Food', account: () => 'Main' };
		expect(filterChips(f, names)).toEqual(['Money out', 'A & B, "C"', 'Food', 'Main', '1 to 14 Jan 2026', 'Largest first']);
		expect(filterChips({ ...NO_FILTER, from: '2025-12-30', to: '2026-01-02' }, names)).toEqual(['30 Dec 2025 to 2 Jan 2026']);
		expect(filterChips({ ...NO_FILTER, to: '2026-01-02' }, names)).toEqual(['To 2 Jan 2026']);
	});
	it('a sort alone leaves no row out', () => {
		expect(narrows({ ...NO_FILTER, sort: 'oldest' })).toBe(false);
		const rows = [{ amountPaise: -5 }, { amountPaise: 9 }, { amountPaise: -20 }];
		expect(sortRows(rows, 'largest').map((r) => r.amountPaise)).toEqual([-20, 9, -5]);
		expect(sortRows(rows, 'oldest').map((r) => r.amountPaise)).toEqual([-20, 9, -5]);
		const mixed = [{ amountPaise: -4_009, currency: 'INR' }, { amountPaise: -4_000, currency: 'USD' }, { amountPaise: 9_000, currency: 'XYZ' }];
		expect(sortRows(mixed, 'largest', { USD: 84 }).map((r) => r.currency)).toEqual(['USD', 'XYZ', 'INR']);
	});
});

describe('saved on the device', () => {
	it('reads what was kept, and nothing from a broken store', async () => {
		const store = new Map<string, string>();
		vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
		const { keepFilters, savedFilters } = await import('../src/lib/tx-filter');
		const mine = [toSaved('Fuel', { ...NO_FILTER, category: 'fuel' })];
		keepFilters('alice', mine);
		expect(savedFilters('alice').map((s) => s.name)).toEqual(['Fuel']);
		expect(savedFilters('bob')).toEqual([]); // the next member on the same phone
		store.set('miserly:register-filters.alice', '{"not":"a list"');
		expect(savedFilters('alice')).toEqual([]);
		// The one list everyone had before goes to whoever opens theirs first, and to no one after.
		store.clear();
		store.set('miserly:register-filters', JSON.stringify(mine));
		expect(savedFilters('bob').map((s) => s.name)).toEqual(['Fuel']);
		expect(savedFilters('alice')).toEqual([]);
		vi.unstubAllGlobals();
	});
});

describe('one account’s filter and order, kept while the app is open', () => {
	it('comes back for that member and that account, and goes when it is cleared', async () => {
		const store = new Map<string, string>();
		vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
		const { keepView, readView } = await import('../src/lib/tx-filter');
		const v = { phone: { ...NO_FILTER, type: 'expense', sort: 'largest' }, window: { q: 'zep', filter: { ...NO_FILTER, category: 'food', from: '2026-01-01' }, sort: 'payee', asc: true } } as const;
		const all = () => true;
		keepView('alice', 'hdfc', v);
		expect(readView('alice', 'hdfc', all)).toEqual(v);
		expect([readView('bob', 'hdfc', all), readView('alice', 'sbi', all)]).toEqual([null, null]);
		// A category deleted since would match nothing, under a chip with no name.
		expect(readView('alice', 'hdfc', () => false)!.window.filter).toEqual({ ...NO_FILTER, from: '2026-01-01' });
		keepView('alice', 'hdfc', { phone: NO_FILTER, window: { q: ' ', filter: NO_FILTER, sort: 'date', asc: false } });
		expect(store.size).toBe(0);
		store.set('miserly:account-view.alice.hdfc', '{"phone":7,"sort":3}');
		expect(readView('alice', 'hdfc', all)).toEqual({ phone: NO_FILTER, window: { q: '', filter: NO_FILTER, sort: 'date', asc: false } });
		vi.unstubAllGlobals();
	});
});
