/**
 * phone-edit.svelte.ts: a transaction tapped on a phone, wherever it lists: it is read fresh and opened
 * in the form (QuickAdd.svelte mounts it), or swiped and duplicated or deleted. Set only by a tap in the
 * browser, so nothing of one person's is ever held on the server.
 */
import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import type { EditRow } from './phone-edit';
import { phoneNotice } from './phone-notice.svelte';
import { refreshInPlace } from './phone-refresh';

export interface MarkRequest {
	readonly account: { readonly id: string; readonly name: string; readonly currency: string; readonly liability: boolean };
	readonly todayIso: string;
	/** Its value today, signed as the account's balance. */
	readonly nowPaise: number;
	/** A value update being changed; without it, a new one. */
	readonly row?: EditRow;
}

export const GONE = 'This transaction is no longer here';
const UNREACHED = "this phone can't reach Miserly";

class PhoneEdit {
	/** Each tap is a fresh object, so the form opens again on the same row. */
	row = $state.raw<EditRow | null>(null);
	mark = $state.raw<MarkRequest | null>(null);
	/** The row being read, tinted meanwhile. */
	opening = $state<string | null>(null);

	async open(id: string): Promise<void> {
		if (this.opening !== null) return;
		this.opening = id;
		try {
			const row = await readRow(id);
			if (row === null) {
				await refreshInPlace();
				phoneNotice.show(GONE);
			} else if (row.kind === 'valuationMark') {
				this.mark = { account: row.account, todayIso: '', nowPaise: row.mark!.targetPaise, row };
			} else this.row = row;
		} catch {
			phoneNotice.show(`Not opened: ${UNREACHED}`);
		} finally {
			this.opening = null;
		}
	}
}
export const phoneEdit = new PhoneEdit();

/** The row as it is now, or null when it's gone. Signed out meanwhile: the page goes to sign-in. */
export async function readRow(id: string): Promise<EditRow | null> {
	const res = await fetch(`/transactions/row?${new URLSearchParams({ id })}`);
	if (res.redirected || res.status === 401) {
		await invalidateAll();
		throw new Error('signed out');
	}
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(String(res.status));
	return (await res.json()) as EditRow;
}

export type Answer = { ok: true; txId?: string; data: Record<string, unknown> } | { ok: false; status: number; errors: Record<string, string>; data?: Record<string, unknown> };
/** Post to an action. A refusal comes back as its messages; throws when Miserly can't be reached. */
export async function postAction(url: string, fields: Record<string, string> | readonly (readonly [string, string])[]): Promise<Answer> {
	const body = new FormData();
	for (const [k, v] of Array.isArray(fields) ? (fields as [string, string][]) : Object.entries(fields)) body.append(k, v);
	const res = await fetch(url, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
	const r = deserialize<{ txId?: string }, { errors?: Record<string, string>; message?: string }>(await res.text());
	if (r.type === 'success') return { ok: true, txId: r.data?.txId, data: r.data ?? {} };
	if (r.type === 'redirect') await invalidateAll(); // Signed out: the page's own load goes to sign-in.
	if (r.type === 'failure') return { ok: false, status: r.status, errors: r.data?.errors ?? { _: r.data?.message ?? 'Try again' }, data: r.data ?? {} };
	return { ok: false, status: r.status ?? 500, errors: { _: r.status === 404 ? GONE : 'Try again' } };
}

export interface RowAct {
	readonly id: string;
	readonly accountId: string;
	readonly updatedAt: string;
	/** "Zepto, ₹2,222.00" */
	readonly what: string;
	/** A transfer goes from both accounts. */
	readonly pair: boolean;
}

/** Duplicate or delete a row, with Undo in the message; false when it wasn't done (the message says why). */
export async function actOnRow(kind: 'duplicate' | 'remove', r: RowAct): Promise<boolean> {
	const index = rowButtons().findIndex((b) => b.dataset.row === r.id);
	try {
		const a = await postAction(`/accounts/${r.accountId}?/${kind === 'duplicate' ? 'duplicateTx' : 'deleteTx'}`, { txId: r.id, expectedUpdatedAt: r.updatedAt });
		if (!a.ok) {
			if (a.status === 409 || a.status === 404) await refreshInPlace();
			phoneNotice.show(a.status === 409 ? 'It was changed meanwhile, and is up to date now. Try again' : (a.errors._ ?? 'Not done. Try again'));
			return false;
		}
		await refreshInPlace();
		if (kind === 'duplicate') phoneNotice.duplicated(r.what, a.txId!);
		else {
			phoneNotice.deleted(r.pair ? `both halves of ${r.what}` : r.what, r.id, r.accountId);
			// A keyboard or a screen reader goes on from the row that took its place.
			requestAnimationFrame(() => {
				const rows = rowButtons();
				if (index >= 0 && document.activeElement?.matches('body, #app-content')) rows[Math.min(index, rows.length - 1)]?.focus({ preventScroll: true });
			});
		}
		return true;
	} catch {
		phoneNotice.show(`Not ${kind === 'duplicate' ? 'duplicated' : 'deleted'}: ${UNREACHED}`);
		return false;
	}
}
const rowButtons = () => [...document.querySelectorAll<HTMLElement>('[data-phone-list] button[data-row]')];
