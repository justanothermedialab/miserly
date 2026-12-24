/**
 * tx-filter.ts: what a list of transactions is narrowed to on a phone: on Transactions the server does it
 * (`filterQuery` is the address, `readFilter` its other end), in one account the page does. The saved ones
 * are kept on the device under the register's own key, so the window shows them too.
 */
import { isRealDate, formatDate } from '$lib/dates';

export type TxType = 'all' | 'income' | 'expense' | 'transfer' | 'mark' | 'uncategorized';
export type TxSort = 'newest' | 'oldest' | 'largest';
export interface TxFilter {
	readonly type: TxType;
	/** Its name as shown; matched whole, not as a search. */
	readonly payee: string;
	readonly category: string;
	readonly account: string;
	readonly from: string;
	readonly to: string;
	readonly sort: TxSort;
}
export const NO_FILTER: TxFilter = { type: 'all', payee: '', category: '', account: '', from: '', to: '', sort: 'newest' };

export const TYPE_NAMES: readonly (readonly [TxType, string])[] = [
	['all', 'Any'],
	['income', 'Money in'],
	['expense', 'Money out'],
	['transfer', 'Transfers'],
	['mark', 'Value updates'],
	['uncategorized', 'Uncategorized']
];
export const SORT_NAMES: readonly (readonly [TxSort, string])[] = [
	['newest', 'Newest first'],
	['oldest', 'Oldest first'],
	['largest', 'Largest first']
];
const nameIn = <K extends string>(list: readonly (readonly [K, string])[], k: K) => list.find(([x]) => x === k)?.[1] ?? '';

/** Rows are left out (a sort alone shows them all). */
export const narrows = (f: TxFilter): boolean => f.type !== 'all' || f.payee !== '' || f.category !== '' || f.account !== '' || f.from !== '' || f.to !== '';
export const filterOn = (f: TxFilter): boolean => narrows(f) || f.sort !== 'newest';

export function filterQuery(f: TxFilter): URLSearchParams {
	const p = new URLSearchParams();
	if (f.type !== 'all') p.set('type', f.type);
	for (const k of ['payee', 'category', 'account', 'from', 'to'] as const) if (f[k]) p.set(k, f[k]);
	if (f.sort !== 'newest') p.set('sort', f.sort);
	return p;
}
/** From an address; anything it doesn't know is left out. */
export function readFilter(p: URLSearchParams): TxFilter {
	const [type, sort] = [p.get('type'), p.get('sort')];
	const day = (k: string) => (isRealDate(p.get(k) ?? '') ? p.get(k)! : '');
	return {
		type: TYPE_NAMES.some(([k]) => k === type) ? (type as TxType) : 'all',
		payee: (p.get('payee') ?? '').slice(0, 300),
		category: p.get('category') ?? '',
		account: p.get('account') ?? '',
		from: day('from'),
		to: day('to'),
		sort: SORT_NAMES.some(([k]) => k === sort) ? (sort as TxSort) : 'newest'
	};
}

/** "1 to 14 Oct", "From 1 Oct 2026", "To 14 Oct 2026". */
function dates(from: string, to: string): string {
	if (from && to) {
		if (from === to) return formatDate(from);
		const [a, b] = [formatDate(from).split(' '), formatDate(to)];
		return `${from.slice(0, 7) === to.slice(0, 7) ? a[0] : from.slice(0, 4) === to.slice(0, 4) ? `${a[0]} ${a[1]}` : a.join(' ')} to ${b}`;
	}
	return from ? `From ${formatDate(from)}` : `To ${formatDate(to)}`;
}
/** What is on, a chip each. */
export function filterChips(f: TxFilter, names: { category: (id: string) => string; account: (id: string) => string }): string[] {
	return [
		...(f.type === 'all' ? [] : [nameIn(TYPE_NAMES, f.type)]),
		...(f.payee ? [f.payee] : []),
		...(f.category ? [names.category(f.category)] : []),
		...(f.account ? [names.account(f.account)] : []),
		...(f.from || f.to ? [dates(f.from, f.to)] : []),
		...(f.sort === 'newest' ? [] : [nameIn(SORT_NAMES, f.sort)])
	];
}

// ── saved, on this device ────────────────────────────────────────────────────
/** One list per member: a phone or a browser two people sign in on showed each the other's, a payee's name in it. */
const KEY = 'miserly:register-filters';
const keyFor = (userId: string) => `${KEY}.${userId}`;
/** The register's shape (`q` is its search); the phone adds `payee`, `account` and `sort`. */
export interface SavedFilter {
	name: string;
	q: string;
	category: string;
	type: TxType;
	from: string;
	to: string;
	payee?: string;
	account?: string;
	sort?: TxSort;
}
export function savedFilters(userId: string): SavedFilter[] {
	try {
		// Up to 26.12.0 there was one list for everyone here: the first member to open theirs keeps it, once.
		const old = localStorage.getItem(KEY);
		if (old !== null) {
			if (localStorage.getItem(keyFor(userId)) === null) localStorage.setItem(keyFor(userId), old);
			localStorage.removeItem(KEY);
		}
		const list: unknown = JSON.parse(localStorage.getItem(keyFor(userId)) ?? '[]');
		return Array.isArray(list) ? (list as SavedFilter[]).filter((f) => typeof f?.name === 'string') : [];
	} catch {
		return [];
	}
}
export function keepFilters(userId: string, list: readonly SavedFilter[]): void {
	try {
		localStorage.setItem(keyFor(userId), JSON.stringify(list));
	} catch {
		// Storage unavailable: the filter still works, it just isn't kept.
	}
}
/** `q` holds the payee too, so the window's register finds the same rows by its search. */
export const toSaved = (name: string, f: TxFilter): SavedFilter => ({ name, q: f.payee, category: f.category, type: f.type, from: f.from, to: f.to, payee: f.payee, account: f.account, sort: f.sort });
export const fromSaved = (s: SavedFilter): TxFilter => ({ ...NO_FILTER, type: s.type ?? 'all', payee: s.payee ?? '', category: s.category ?? '', account: s.account ?? '', from: s.from ?? '', to: s.to ?? '', sort: s.sort ?? 'newest' });

// ── one account's filter and order, kept while the app is open ───────────────
/** An account's page keeps what it was narrowed to through Back, another page and a reload, as All transactions
 *  does by its address. For this window or tab only, per member and account. The phone's Filter and the
 *  window's own fields are two sets; `sort` is the window's column header. */
export interface AccountView {
	readonly phone: TxFilter;
	readonly window: { readonly q: string; readonly filter: TxFilter; readonly sort: string; readonly asc: boolean };
}
const viewKey = (userId: string, accountId: string) => `miserly:account-view.${userId}.${accountId}`;
export function keepView(userId: string, accountId: string, v: AccountView): void {
	try {
		const key = viewKey(userId, accountId);
		const plain = !filterOn(v.phone) && !filterOn(v.window.filter) && v.window.q.trim() === '' && v.window.sort === 'date' && !v.window.asc;
		if (plain) sessionStorage.removeItem(key);
		else sessionStorage.setItem(key, JSON.stringify({ ...v.window, phone: filterQuery(v.phone).toString(), filter: filterQuery(v.window.filter).toString() }));
	} catch {
		// Storage unavailable: the filter lasts while the page is open.
	}
}
/** What was kept, or null. `category`: one deleted or hidden since is left out, or nothing would match and no name say why. */
export function readView(userId: string, accountId: string, category: (id: string) => boolean): AccountView | null {
	try {
		const d = JSON.parse(sessionStorage.getItem(viewKey(userId, accountId)) ?? 'null') as Record<string, unknown> | null;
		if (!d) return null;
		const filter = (q: unknown): TxFilter => {
			const f = readFilter(new URLSearchParams(typeof q === 'string' ? q : ''));
			return f.category === '' || category(f.category) ? f : { ...f, category: '' };
		};
		return { phone: filter(d.phone), window: { q: typeof d.q === 'string' ? d.q : '', filter: filter(d.filter), sort: typeof d.sort === 'string' ? d.sort : 'date', asc: d.asc === true } };
	} catch {
		return null;
	}
}

/** One account's rows are all in the page, so it narrows them itself, by the server's rules (activityPage). */
export function matchesFilter(f: TxFilter, r: { readonly date: string; readonly amountPaise: number; readonly kind: string; readonly transfer: boolean; readonly categoryId: string | null; readonly payeeName: string | null }): boolean {
	const plain = r.kind === 'ordinary' && !r.transfer;
	if (f.type === 'income' && !(plain && r.amountPaise > 0)) return false;
	if (f.type === 'expense' && !(plain && r.amountPaise < 0)) return false;
	if (f.type === 'transfer' && !r.transfer) return false;
	if (f.type === 'mark' && r.kind !== 'valuationMark') return false;
	if (f.type === 'uncategorized' && !(plain && r.categoryId === null)) return false;
	return !(f.payee && r.payeeName !== f.payee) && !(f.category && r.categoryId !== f.category) && !(f.from && r.date < f.from) && !(f.to && r.date > f.to);
}
/** Rows come newest first. `weights`: a currency's worth in base (rateWeights), so "Largest first" puts $4,000 above
 *  ₹4,000; one without a rate goes by its own figure. */
export function sortRows<R extends { readonly amountPaise: number; readonly currency?: string }>(rows: readonly R[], sort: TxSort, weights: Readonly<Record<string, number>> = {}): R[] {
	const worth = (r: R) => Math.abs(r.amountPaise) * (weights[r.currency ?? ''] ?? 1);
	if (sort === 'oldest') return [...rows].reverse();
	return sort === 'largest' ? [...rows].sort((a, b) => worth(b) - worth(a)) : [...rows];
}
