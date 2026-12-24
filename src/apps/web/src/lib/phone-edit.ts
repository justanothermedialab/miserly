/**
 * phone-edit.ts: one transaction as the phone's form opens it, and what about it can change. The same
 * limits as the window's cells (the register's and All transactions'), in one place, for the form.
 * Pure, so the server fills the row and the tests read the rules.
 */

/** A row read fresh when it is tapped (`/transactions/row`), whatever list it was tapped in. */
export interface EditRow {
	readonly id: string;
	readonly kind: 'ordinary' | 'valuationMark';
	readonly date: string;
	/** Signed, in the account's currency. */
	readonly amountPaise: number;
	readonly account: { readonly id: string; readonly name: string; readonly currency: string; readonly liability: boolean; readonly open: boolean };
	/** False once the account is no longer shared with this member: they only read. */
	readonly canWrite: boolean;
	readonly payeeName: string | null;
	readonly categoryId: string | null;
	readonly categoryName: string | null;
	readonly takesCategory: boolean;
	/** The whole note, never cut as a list's is. */
	readonly notes: string;
	readonly transfer: null | {
		/** `hidden`: in an account this member can't change; `left`: its owner has left the group. */
		readonly state: 'open' | 'closed' | 'hidden' | 'left';
		readonly accountId: string | null;
		/** The other account, or who moved the money when it can't be seen ("Bob"). */
		readonly name: string;
		/** Set when the other side is in another currency. */
		readonly currency: string | null;
		readonly amountPaise: number | null;
	};
	/** A value update: what it was set to (signed), and the balance just before it. */
	readonly mark: null | { readonly targetPaise: number; readonly beforePaise: number };
	/** A shared account: who entered it, and this member's part on that day. */
	readonly enteredBy: string | null;
	readonly share: null | { readonly bp: number; readonly paise: number };
	readonly updatedAt: string;
}

/** What to change; a field that isn't there stays as it is. */
export interface RowChange {
	readonly accountId?: string;
	/** The other account (a transfer), or the payee's name ('' for none); never both. */
	readonly otherId?: string;
	readonly payee?: string;
	readonly date?: string;
	readonly amountPaise?: number;
	readonly categoryId?: string | null;
	readonly notes?: string;
}

export interface EditRules {
	/** Why the rest can't change, in the window's words. */
	readonly why: string | null;
	readonly amount: boolean;
	/** Money out can become money in. */
	readonly sign: boolean;
	readonly payee: boolean;
	readonly category: boolean;
	readonly account: boolean;
	readonly date: boolean;
	readonly notes: boolean;
	readonly duplicate: boolean;
	readonly remove: boolean;
}

const NOTHING: EditRules = { why: null, amount: false, sign: false, payee: false, category: false, account: false, date: false, notes: false, duplicate: false, remove: false };
const ALL: EditRules = { why: null, amount: true, sign: true, payee: true, category: true, account: true, date: true, notes: true, duplicate: true, remove: true };

export function editRules(r: EditRow): EditRules {
	if (!r.canWrite) return { ...NOTHING, why: 'This account is no longer shared with you, so its rows can only be read.' };
	const plain = r.kind === 'ordinary' && r.transfer === null;
	if (!r.account.open) {
		return plain
			? { ...NOTHING, category: true, why: "This account is closed: only a row's category can change. Reopen it to change the rest." }
			: { ...NOTHING, why: 'This account is closed. Reopen it to change its rows.' };
	}
	if (r.kind === 'valuationMark') return { ...NOTHING, amount: true, date: true, notes: true, remove: true };
	if (plain) return ALL;
	const t = r.transfer!;
	if (t.state === 'hidden') return { ...NOTHING, notes: true, why: "The other half of this transfer is in an account you can't see. Only its notes can be changed here." };
	if (t.state === 'closed') return { ...NOTHING, why: 'The other half of this transfer is in a closed account. Reopen it to change this row.' };
	if (t.state === 'left') {
		return { ...NOTHING, amount: true, date: true, notes: true, remove: true, why: `${t.name} has left the group, so only this half can be changed. A new amount or date makes it an ordinary transaction.` };
	}
	// Between currencies both amounts are facts: this side's changes here, the other's in its own account.
	if (t.currency !== null) return { ...ALL, sign: false, payee: false, category: r.takesCategory };
	return { ...ALL, category: r.takesCategory };
}
