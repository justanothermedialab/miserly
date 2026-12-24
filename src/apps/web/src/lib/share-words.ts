/**
 * share-words.ts: what sharing an account says, the same in the window and on a phone (H2). Kept
 * short, and what changes for whom.
 */
/** `people`: how many hold it, the new one included. `stated`: the owner has set a split, so a new person starts at 0%. */
interface Split {
	readonly people: number;
	readonly stated: boolean;
}
export const BEFORE_SHARING = 'Only you can see this account. People you share it with can view and edit transactions from today.';

export const shareQuestion = (name: string, s: Split): string =>
	`${name} can view and edit transactions from today. ${name} will see the balance, but not older transactions. ${
		s.stated ? `${name} starts at 0% until you change the split.` : s.people === 2 ? "You'll split it 50/50." : "You'll all have equal parts."
	}`;
export const sharedNow = (name: string, s: Split): string => `Shared with ${name}.${s.stated ? '' : s.people === 2 ? ' You split it 50/50.' : ' You all have equal parts.'}`;

/** `keeps`: they had the account on an earlier day, so those days stay visible to them (H2 RD9). */
export const stopQuestion = (name: string, keeps: boolean): string =>
	keeps ? `${name} won't see new transactions. Older ones stay visible but can't be edited.` : `${name} will lose access to this account.`;

/** With two people one's part is the rest of the other's: "70" gives "30". Null while it isn't a percentage. */
export function restOf(typed: string): string | null {
	const t = typed.trim().replace(/%$/u, '').trim();
	if (!/^\d{1,3}(\.\d{1,2})?$/u.test(t)) return null;
	const bp = 10_000 - Math.round(Number(t) * 100);
	return bp < 0 ? null : String(bp / 100);
}
