/**
 * phone-rows.ts: a row of the feed (All transactions, the Dashboard's Recent activity, a search) as the
 * phone's list shows it: two lines, the same wherever it is.
 */
import { noPayeeName } from './row-name';
import { flowToneClass, toneClass } from '$lib/format';
import type { BoundMoney } from '$lib/format-context';
import type { RowAct } from '$lib/phone-edit.svelte';
import type { PhoneTx } from '$lib/components/phone/PhoneTxList.svelte';

export interface FeedRow {
	readonly id: string;
	readonly date: string;
	readonly accountId: string;
	readonly updatedAt: string;
	/** A transfer's other side: null when this viewer can't see it. */
	readonly counterpartAccountId: string | null;
	readonly counterpartClosed: boolean;
	readonly entryType: 'ordinary' | 'transfer' | 'valuationMark';
	readonly accountName: string;
	readonly amountPaise: number;
	readonly currency: string;
	readonly payeeName: string | null;
	readonly categoryId: string | null;
	readonly categoryName: string | null;
	readonly transferFromName: string | null;
	readonly transferToName: string | null;
	readonly markTargetPaise: number | null;
	readonly enteredByName: string | null;
	readonly notes: string | null;
}

/** A transfer's other side: the account, or (hidden from this viewer, P0) the person who moved it. */
export function otherSide(r: FeedRow): string {
	// Direction from the leg's sign (comparing names flipped it for two accounts of one name).
	const outflow = r.amountPaise < 0;
	const name = outflow ? r.transferToName : r.transferFromName;
	return `${outflow ? 'To' : 'From'} ${name ?? r.enteredByName ?? 'another account'}`;
}

/** What Duplicate and Delete need of a row; null when it can't be duplicated. */
export function rowActOf(r: PhoneTx): RowAct | null {
	if (!r.swipe) return null;
	return { id: r.id, accountId: r.swipe.accountId, updatedAt: r.swipe.updatedAt, what: `${r.name}, ${r.amount.replace(/^[−+]/u, '')}`, pair: !!r.transfer };
}

export function feedRow(m: BoundMoney, r: FeedRow): PhoneTx {
	const pair = r.entryType === 'transfer' && r.transferFromName !== null && r.transferToName !== null;
	const mark = r.entryType === 'valuationMark';
	const name = pair ? `${r.transferFromName} to ${r.transferToName}` : r.entryType === 'transfer' ? otherSide(r) : mark ? 'Value update' : (r.payeeName ?? noPayeeName(r));
	// The feed has open accounts only; a transfer whose other half can't be changed isn't swiped.
	const whole = r.entryType !== 'transfer' || (r.counterpartAccountId !== null && !r.counterpartClosed);
	return {
		swipe: whole ? { accountId: r.accountId, updatedAt: r.updatedAt, duplicate: !mark } : undefined,
		id: r.id,
		date: r.date,
		transfer: r.entryType === 'transfer',
		name,
		detail: mark ? (r.markTargetPaise === null ? '' : `Now ${m.money(Math.abs(r.markTargetPaise), { currency: r.currency })}`) : (r.categoryName ?? (r.entryType === 'transfer' ? 'Transfer' : 'Uncategorized')),
		warn: r.entryType === 'ordinary' && r.categoryName === null,
		// One entry for both sides of a transfer, so no sign; everything else has one.
		amount: pair ? m.money(Math.abs(r.amountPaise), { currency: r.currency }) : m.signedMoney(r.amountPaise, { currency: r.currency }),
		tone: r.entryType === 'transfer' ? '' : mark ? toneClass(r.amountPaise) : flowToneClass(r.amountPaise),
		aside: pair ? (r.notes ?? '') : r.accountName,
		currency: r.currency
	};
}
