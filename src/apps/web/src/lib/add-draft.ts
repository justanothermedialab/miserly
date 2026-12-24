/**
 * add-draft.ts: what is typed in the phone's Add, kept on that phone until it is saved or thrown away.
 * Android closes a page that is left for another app, and what was typed went with it. One per member:
 * a phone two people sign in on never shows one the other's. Signing out clears it.
 * The same shape carries a half-typed transaction between the window's Add and the phone's, when the desktop
 * window is dragged across the phone layout's width (QuickAdd.svelte).
 */
export interface AddDraft {
	amount: string;
	out: boolean;
	accountId: string;
	payee: string;
	/** The other account, when it is a transfer. */
	toId: string;
	category: string;
	ownCategory: boolean;
	date: string;
	notes: string;
	received: string;
	rate: string;
	byRate: boolean;
}
/** An amount typed into the window's field as the phone's keys would have it; '' when it isn't one. */
export function keyedAmount(typed: string): string {
	const t = typed.replace(/[,\s]/gu, '');
	return /^\d{0,11}(\.\d{0,2})?$/u.test(t) ? t : '';
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const store = (): Store | null => {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null; // Storage is turned off: nothing is kept, as before.
	}
};
const KEY = 'miserly.phone.addDraft';
const keyFor = (userId: string) => `${KEY}.${userId}`;
const TEXTS = ['amount', 'accountId', 'payee', 'toId', 'category', 'date', 'notes', 'received', 'rate'] as const;
const FLAGS = ['out', 'ownCategory', 'byRate'] as const;

export function keepDraft(userId: string, draft: AddDraft, to = store()): void {
	try {
		to?.setItem(keyFor(userId), JSON.stringify(draft));
	} catch {
		// Full: it isn't kept.
	}
}
export function dropDraft(userId: string, from = store()): void {
	try {
		from?.removeItem(keyFor(userId));
	} catch {
		// Nothing to drop.
	}
}
/** The draft, or null when there is none or it isn't one this version can read. */
export function readDraft(userId: string, from = store()): AddDraft | null {
	try {
		const d = JSON.parse(from?.getItem(keyFor(userId)) ?? 'null') as Record<string, unknown> | null;
		if (!d || !TEXTS.every((k) => typeof d[k] === 'string') || !FLAGS.every((k) => typeof d[k] === 'boolean')) return null;
		if (!/^\d*(\.\d*)?$/u.test(d.amount as string) || !/^\d{4}-\d{2}-\d{2}$/u.test(d.date as string)) return null;
		return Object.fromEntries([...TEXTS, ...FLAGS].map((k) => [k, d[k]])) as unknown as AddDraft;
	} catch {
		return null;
	}
}
