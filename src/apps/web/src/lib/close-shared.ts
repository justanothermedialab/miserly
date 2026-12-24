/**
 * close-shared.ts: what closing a shared account says about the other people in it (F1 RD15, H2). The money
 * left goes to one account, or is written off, so each one's part of it is named before anything moves.
 */
import { formatShare } from './format';

export interface ClosingHolder {
	readonly userId: string;
	readonly displayName: string;
	readonly shareBp: number;
}
const list = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`);

/**
 * "Bob's share is ₹5,000 (50%).", or null when nobody else holds the account. `left` is the balance, signed (a
 * debt is below zero); `money` writes an amount in the account's currency. Someone at 0% has no part to name.
 */
export function othersPart(holders: readonly ClosingHolder[], viewerId: string, left: number, money: (paise: number) => string): string | null {
	const parts = holders.filter((h) => h.userId !== viewerId && h.shareBp > 0 && left !== 0);
	if (parts.length === 0) return null;
	return parts.map((h) => `${h.displayName}'s share is ${money(Math.round((Math.abs(left) * h.shareBp) / 10_000)).replace(/\.00$/u, '')} (${formatShare(h.shareBp)}).`).join(' ');
}
/** "This account will close for Bob too.", or null. */
export function closesFor(holders: readonly ClosingHolder[], viewerId: string): string | null {
	const others = holders.filter((h) => h.userId !== viewerId);
	return others.length === 0 ? null : `This account will close for ${list(others.map((h) => h.displayName))} too.`;
}
