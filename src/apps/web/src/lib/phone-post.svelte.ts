/**
 * phone-post.svelte.ts: saving from a phone's sheet: one post at a time, a refusal beside its field or
 * above the button, and what was typed kept when Miserly can't be reached.
 */
import { postAction } from './phone-edit.svelte';

export interface Problem {
	readonly title: string;
	readonly text: string;
}
const full = (s: string) => (/[.?!]$/u.test(s) ? s : `${s}.`);

export class PhonePost {
	busy = $state(false);
	errors = $state.raw<Record<string, string>>({});
	problem = $state.raw<Problem | null>(null);
	/** What the last answer held beside its messages. */
	data: Record<string, unknown> = {};
	/** The last thing saved: a doubled tap on Save, while the sheet is still there, doesn't save it again. */
	#saved = { what: '', at: 0 };

	clear(field?: string): void {
		if (field === undefined) this.errors = {};
		else if (this.errors[field]) this.errors = Object.fromEntries(Object.entries(this.errors).filter(([k]) => k !== field));
		this.problem = null;
	}
	fail(field: string, text: string): void {
		this.errors = { ...this.errors, [field]: text };
	}
	/** Post to an action; true once it is saved. `fields` names the ones the sheet shows; any other message goes above the button. */
	async send(url: string, body: Record<string, string> | readonly (readonly [string, string])[], fields: readonly string[] = [], what = 'Not saved'): Promise<boolean> {
		const same = JSON.stringify([url, body]);
		if (this.busy || (same === this.#saved.what && Date.now() - this.#saved.at < 1000)) return false;
		this.busy = true;
		this.clear();
		try {
			const a = await postAction(url, body);
			this.data = a.data ?? {};
			if (a.ok) {
				this.#saved = { what: same, at: Date.now() };
				return true;
			}
			const here = Object.entries(a.errors).filter(([k]) => fields.includes(k));
			this.errors = Object.fromEntries(here);
			const other = Object.entries(a.errors).find(([k]) => !fields.includes(k));
			if (other) this.problem = { title: `${what}.`, text: full(other[1]) };
			return false;
		} catch {
			this.problem = { title: `${what}: this phone can't reach Miserly.`, text: 'What you typed is still here. Try again once it can.' };
			return false;
		} finally {
			this.busy = false;
		}
	}
}
