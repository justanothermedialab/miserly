/**
 * phone-reach.svelte.ts: a phone that loses Miserly (its Wi-Fi, the computer asleep) keeps the app. SvelteKit
 * reads a page's data through window.fetch, and a failed read ends in the browser's own error page
 * (load_root_error_page in its client.js), so on a phone the read is held until Miserly answers, with
 * "Can't reach Miserly" over the page meanwhile (+layout.svelte).
 */
interface Held {
	/** The page it is for. */
	readonly path: string;
	readonly retry: () => Promise<void>;
}
/** What stands in front of the server says it is gone. */
const GONE = new Set([502, 503, 504]);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SUFFIX = '/__data.json';

class PhoneReach {
	held = $state.raw<readonly Held[]>([]);
	trying = $state(false);

	/** Reads pages through here while `on` says so; the returned function puts fetch back. */
	watch(on: () => boolean): () => void {
		const real = window.fetch;
		const ours: typeof fetch = (input, init) => {
			const url = new URL(input instanceof Request ? input.url : input, location.href);
			if (!on() || url.origin !== location.origin || !url.pathname.endsWith(SUFFIX)) return real(input, init);
			return this.#read(() => real(input, init), url.pathname.slice(0, -SUFFIX.length) || '/');
		};
		window.fetch = ours;
		return () => {
			if (window.fetch === ours) window.fetch = real;
		};
	}
	async #read(ask: () => Promise<Response>, path: string): Promise<Response> {
		const answer = async () => {
			const res = await ask().catch(() => null);
			return res && !GONE.has(res.status) ? res : null;
		};
		const first = await answer();
		if (first) return first;
		await wait(700); // A phone just woken has no network for a moment.
		const second = await answer();
		if (second) return second;
		return new Promise((resolve) => {
			const one: Held = {
				path,
				retry: async () => {
					const res = await answer();
					if (!res) return;
					this.held = this.held.filter((h) => h !== one);
					resolve(res);
				}
			};
			this.held = [...this.held, one];
		});
	}
	async retry(): Promise<void> {
		if (this.trying) return;
		this.trying = true;
		try {
			await Promise.all(this.held.map((h) => h.retry()));
		} finally {
			this.trying = false;
		}
	}
}
export const phoneReach = new PhoneReach();
