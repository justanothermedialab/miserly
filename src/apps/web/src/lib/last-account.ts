/**
 * last-account.ts: the account a new entry starts on (C2 RD6), the one last used for this kind of
 * entry on this device. Quick add and the phone's Add share it.
 */
import { moduleProfile } from '$lib/modules';

export type EntryKind = 'out' | 'in' | 'transfer';
interface Entry { readonly id: string; readonly type: string; readonly currency: string; readonly shared?: boolean }

const LAST_ACCOUNT_KEY = 'miserly:lastAccount'; // the old key: one account for every kind
const lastKey = (kind: EntryKind) => `${LAST_ACCOUNT_KEY}:${kind}`;

/** The register's column words: a card or a loan says Charge and Payment. */
const LIABILITY = new Set(['creditCard', 'loan', 'otherLiability']);
export const isLiability = (type: string | undefined): boolean => LIABILITY.has(type ?? '');
export const isHolding = (type: string): boolean => moduleProfile(type)?.sectionShape === 'holding';

export function readLast(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** The account last used for `kind`, else your own first bank account; never a holding for an expense. */
export function lastAccount(accounts: readonly Entry[], kind: EntryKind, baseCurrency: string): string {
	const fits = (a: Entry) => kind !== 'out' || !isHolding(a.type);
	for (const key of [lastKey(kind), ...(kind === 'out' ? [LAST_ACCOUNT_KEY] : [])]) {
		const saved = readLast(key);
		const hit = saved ? accounts.find((a) => a.id === saved) : undefined;
		if (hit && fits(hit)) return hit.id;
	}
	// First use: a bank account in the base currency before a foreign one (it opened on US Checking),
	// and one of your own before a shared one, where the others would see it.
	return (
		accounts.find((a) => a.type === 'bank' && a.currency === baseCurrency && !a.shared) ??
		accounts.find((a) => a.type === 'bank' && a.currency === baseCurrency) ??
		accounts.find((a) => a.type === 'bank') ??
		accounts.find(fits) ??
		accounts[0]
	)?.id ?? '';
}

export function rememberAccount(kind: EntryKind, id: string): void {
	try {
		localStorage.setItem(lastKey(kind), id);
	} catch {
		// Storage unavailable: the default falls back to the first bank account.
	}
}
