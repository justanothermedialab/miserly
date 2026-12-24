/**
 * start-date.ts: money dated before its account's start date. It is allowed (C4 RD5) and every balance counts
 * it, but the net worth line counts the account only from its start, so the forms and the account's page say
 * so and offer to move the start (F1 RD26).
 */
import { formatDate } from './dates';

export interface Started {
	readonly label: string;
	/** Null for one that opened with nothing, or whose opening isn't the viewer's to see. */
	readonly openingDate?: string | null;
}
/** Which of the accounts a transaction is in start after its date. */
export const startAfter = <A extends Started>(date: string, accounts: readonly (A | undefined)[]): A[] =>
	date === '' ? [] : accounts.filter((a): a is A => !!a?.openingDate && date < a.openingDate);

/** Under Date in the Add forms, with what its tick does. */
export function startNote(date: string, late: readonly Started[]): { readonly text: string; readonly move: string } | null {
	const [a, b] = late;
	if (!a) return null;
	const day = formatDate(date);
	return b
		? { text: `${a.label} starts on ${formatDate(a.openingDate!)} and ${b.label} on ${formatDate(b.openingDate!)}. This won't show in net worth before then.`, move: `Change both start dates to ${day}` }
		: { text: `${a.label} starts on ${formatDate(a.openingDate!)}. This won't show in net worth before then.`, move: `Change start date to ${day}` };
}

/** Above the account's own transactions. */
export const beforeStartText = (b: { readonly count: number; readonly start: string }): string =>
	`${b.count === 1 ? '1 transaction is' : `${b.count} transactions are`} older than this account's start date, ${formatDate(b.start)}. ${b.count === 1 ? "It won't" : "They won't"} show in net worth before then.`;

/** An account with nothing at all yet. One that began with money has a first line, its starting balance, or the
 *  balance on the day a member joined: "No transactions yet" beside that figure read as a contradiction (B5). */
export const nothingYet = (v: {
	readonly rows: readonly unknown[];
	readonly account: { readonly openingPaise: number };
	readonly access: { readonly joined: unknown };
}): boolean => v.rows.length === 0 && v.account.openingPaise === 0 && !v.access.joined;
