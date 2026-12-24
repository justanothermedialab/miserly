/**
 * reopen-words.ts: what reopening an account says. The money that left as it closed stays where it went, so an
 * account that opens at nothing says why, and how to bring it back (F1 RD28).
 */
/** The transaction that took an account to nothing: its amount as the account has it, and where it went. */
export interface Emptied {
	readonly amountPaise: number;
	readonly how: 'transfer' | 'adjustment';
	/** The other account, when the viewer can see it. */
	readonly other: string | null;
}
export function reopenedWords(e: Emptied | null, money: (paise: number) => string): string {
	if (!e) return 'Account reopened.';
	const [gone, much] = [e.amountPaise < 0, money(Math.abs(e.amountPaise)).replace(/\.00$/u, '')];
	const why =
		e.how === 'adjustment' ? `${much} was ${gone ? 'written off' : 'adjusted'}` : gone ? `${much} was moved${e.other ? ` to ${e.other}` : ' out'}` : `${much} was paid${e.other ? ` from ${e.other}` : ' in'}`;
	return `Account reopened. The balance is ${money(0).replace(/\.00$/u, '')} because ${why}. Delete that ${e.how === 'transfer' ? 'transfer' : 'entry'} to ${gone ? 'bring it back' : 'undo it'}.`;
}
