/**
 * edit-notice.svelte.ts: the window's message for a figure changed in place, with its Undo (C4 RD10). It
 * floats over the bottom of the page (EditNotice.svelte), because a message above the table would push the
 * rows down while the person is typing in the next one (ACTUAL-PARITY #12). Set only by something done in the
 * browser, so nothing of one person's is ever held on the server. The phone has its own (phone-notice).
 */
import { deserialize } from '$app/forms';

export interface Shown {
	readonly text: string;
	readonly bad?: boolean;
	/** Puts it back; answers null once done, or why not. */
	readonly undo?: () => Promise<string | null>;
	readonly done?: string;
}

class EditNotice {
	now = $state.raw<Shown | null>(null);
	busy = $state(false);

	/** `undo` runs once: the message then says it is back, or why it isn't. */
	show(said: string, done: string, undo: () => Promise<string | null>): void {
		this.now = { text: `${said}.`, undo, done: `${done}.` };
	}
	clear(): void {
		this.now = null;
	}
	async undo(): Promise<void> {
		const of = this.now;
		if (!of?.undo || this.busy) return;
		this.busy = true;
		let why: string | null;
		try {
			why = await of.undo();
		} catch {
			why = "the app didn't answer. Try again";
		}
		this.busy = false;
		if (this.now !== of) return; // Another change was saved meanwhile, and says so.
		this.now = why === null ? { text: of.done! } : { text: `Not undone: ${why.charAt(0).toLowerCase()}${why.slice(1)}.`, bad: true };
	}
}
export const editNotice = new EditNotice();

/** Post an Undo to an action. `took` gets a success's data, to patch or reload the page by. */
export async function postUndo(url: string, fields: Record<string, string>, took: (data: Record<string, unknown> | undefined) => Promise<void>): Promise<string | null> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	const res = await fetch(url, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
	const r = deserialize<Record<string, unknown>, { errors?: Record<string, string> }>(await res.text());
	if (r.type === 'success') {
		await took(r.data);
		return null;
	}
	return (r.type === 'failure' && Object.values(r.data?.errors ?? {})[0]) || 'reload the page and look again';
}
