/**
 * phone-notice.svelte.ts: the phone's one short message at the bottom, with Undo ("Saved Swiggy,
 * ₹450.00"), and the row it is about, tinted where it lists. Set only by a tap in the browser, so
 * nothing of one person's is ever held on the server.
 */
import { deserialize } from '$app/forms';
import { refreshInPlace } from './phone-refresh';

const SHOWN_FOR = 8000;
/** A message of two sentences or more takes longer to read. */
const LONG = 70;

class PhoneNotice {
	text = $state<string | null>(null);
	/** The row it is about; its tint goes with the message. */
	rowId = $state<string | null>(null);
	/** Or the rows, when it is about several. */
	rowIds = $state.raw<ReadonlySet<string>>(new Set());
	undo = $state.raw<(() => void) | null>(null);
	/** A sheet shows it in place of the page (the page under a sheet can't be tapped). */
	inSheet = $state(false);
	/** The page has a button of its own above the bar (Apply all): the message stands over it. */
	raised = $state(false);
	/** When the last one came: a tap meant for what was there before it is known by this (hasty-tap.ts). */
	shownAt = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;

	show(text: string, rowId: string | null = null, undo: (() => void) | null = null): void {
		clearTimeout(this.#timer);
		this.shownAt = Date.now();
		[this.text, this.rowId, this.undo, this.rowIds] = [text, rowId, undo, new Set()];
		this.#timer = setTimeout(() => this.clear(), text.length > LONG ? 2 * SHOWN_FOR : SHOWN_FOR);
	}
	clear(): void {
		clearTimeout(this.#timer);
		[this.text, this.rowId, this.undo, this.rowIds] = [null, null, null, new Set()];
	}
	/** A message whose Undo posts to an action, and says how that went. */
	#undoable(text: string, id: string | null, [doing, done, failed]: [string, string, string], url: string, fields: Record<string, string> | readonly (readonly [string, string])[]): void {
		const undo = async () => {
			this.show(doing);
			const body = new FormData();
			for (const [k, v] of Array.isArray(fields) ? (fields as [string, string][]) : Object.entries(fields)) body.append(k, v);
			let why = "this phone can't reach Miserly";
			let refused = false; // By Miserly, for a reason that stays: asking again would get the same answer.
			try {
				const res = await fetch(url, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
				const r = deserialize<Record<string, unknown>, { errors?: { _?: string } }>(await res.text());
				const no = r.type === 'failure' ? r.data?.errors?._ : undefined;
				refused = no !== undefined;
				why = r.type === 'success' ? '' : no ? `${no.charAt(0).toLowerCase()}${no.slice(1)}` : 'try again';
			} catch {
				// Said below: nothing has changed.
			}
			if (why === '') {
				await refreshInPlace();
				this.show(done);
			} else this.show(`${failed}: ${why}`, id, refused ? null : () => void undo());
		};
		this.show(text, id, () => void undo());
	}
	/** Several rows at once: their Undo posts every id. */
	bulk(text: string, said: { doing: string; done: string; failed: string }, url: string, fields: readonly (readonly [string, string])[], tint: readonly string[] = []): void {
		this.#undoable(text, null, [said.doing, said.done, said.failed], url, fields);
		this.rowIds = new Set(tint);
	}
	/** A change saved. When it changed a figure (`undo`), its Undo puts back all that the save changed (C4 RD10). */
	changed(said: string, id: string | null, accountId: string, undo: { readonly token: string; readonly done: string } | null): void {
		if (undo) this.#undoable(said, id, ['Putting it back', undo.done, 'Not undone'], `/accounts/${accountId}?/undoEdit`, { token: undo.token });
		else this.show(said, id);
	}
	/** "Saved ...", whose Undo takes the row (and a transfer's other half) out again. */
	saved(what: string, id: string | undefined, verb = 'Saved'): void {
		if (id) this.#undoable(`${verb} ${what}`, id, [`Removing ${what}`, `Removed ${what}`, 'Not removed'], '/transactions?/bulkTx', { op: 'delete', ids: id });
		else this.show(`${verb} ${what}`);
	}
	duplicated(what: string, id: string): void {
		this.saved(what, id, 'Duplicated');
	}
	/** "Deleted ...", whose Undo brings it (and a transfer's other half) back. */
	deleted(what: string, id: string, accountId: string): void {
		this.#undoable(`Deleted ${what}`, id, [`Bringing back ${what}`, `Brought back ${what}`, 'Not brought back'], `/accounts/${accountId}?/restoreTx`, { txId: id });
	}
}

export const phoneNotice = new PhoneNotice();
