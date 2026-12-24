/**
 * undo-words.ts: what a save says when it changed an amount or a value, and what its Undo says once it has
 * put it back, in the window and on the phone.
 */
import type { MoneyCallOpts } from './format-context';

/** What a save answers with when it can be undone (server/edit-undo.ts). */
export interface EditUndo {
	readonly token: string;
	readonly kind: 'amount' | 'value';
	/** Signed; null for a value update just added. */
	readonly was: number | null;
	readonly now: number;
	/** Nothing but the figure changed. */
	readonly only: boolean;
}

interface Money {
	money(paise: number, opts?: MoneyCallOpts): string;
	signedMoney(paise: number, opts?: MoneyCallOpts): string;
}

/** `name`: the row's payee or other account, or the account a value is of; '' for a row with neither. */
export function undoWords(u: EditUndo, name: string, m: Money, currency: string): { readonly said: string; readonly done: string } {
	const plain = (p: number) => m.money(Math.abs(p), { currency });
	if (u.was === null) return { said: `${name} updated to ${plain(u.now)}`, done: `${name} is back as it was` };
	if (!u.only) return { said: `Saved ${name === '' ? '' : `${name}, `}${plain(u.now)}`, done: `${name || 'The transaction'} is back as it was` };
	// Money out that became money in has the same figure on both sides without its sign.
	const flipped = Math.sign(u.was) * Math.sign(u.now) < 0;
	const say = (p: number) => (flipped && u.kind === 'amount' ? m.signedMoney(p, { currency }) : plain(p));
	const what = u.kind === 'value' ? `${name}'s value` : name || 'The amount';
	return { said: `${what} changed from ${say(u.was)} to ${say(u.now)}`, done: `${what} is back to ${say(u.was)}` };
}
