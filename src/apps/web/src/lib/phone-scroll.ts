/**
 * phone-scroll.ts: where a phone's page stands. The page scrolls inside #app-content, which SvelteKit knows
 * nothing of, so between two views of one page (a report and a category in it, one account and another)
 * the old place stayed. A page opened starts at its top; the phone's Back finds the place it was left at.
 * What replaces its own address (a month tapped, a filter changed) stays where it is.
 */
import { afterNavigate, beforeNavigate } from '$app/navigation';
import { wanted } from './list-pages';

const pane = () => document.getElementById('app-content');
const index = () => Number((history.state as Record<string, unknown> | null)?.['sveltekit:history'] ?? 0);

/** A long list comes back a page at a time, the next one asked for as its end comes near: it goes as far as
 *  the list reaches, and on with each page, for 4 seconds at most and never against a finger. The months
 *  on the way there aren't shown, and all the rows it had are asked for at once. */
async function standAt(at: number, rows = 0): Promise<void> {
	const main = pane();
	if (!main) return;
	let held = true;
	const release = () => (held = false);
	main.addEventListener('pointerdown', release, { once: true });
	main.addEventListener('wheel', release, { once: true, passive: true });
	main.style.overflowAnchor = 'none';
	const end = Date.now() + 4000;
	wanted.rows = rows;
	do {
		main.scrollTop = at;
		if (main.scrollTop >= at - 1) break;
		main.style.opacity = '0';
		await new Promise((r) => requestAnimationFrame(r));
	} while (held && Date.now() < end && document.querySelector('[data-phone-list] [data-more]'));
	wanted.rows = 0;
	main.style.opacity = '';
	main.style.overflowAnchor = '';
	main.removeEventListener('pointerdown', release);
	main.removeEventListener('wheel', release);
}

/** For the layout. */
export function keepPlace(on: () => boolean): void {
	const left = new Map<number, { at: number; rows: number }>();
	let here = 0;
	beforeNavigate(() => {
		left.set(here, { at: pane()?.scrollTop ?? 0, rows: document.querySelectorAll('[data-phone-list] [data-txrow]').length });
	});
	afterNavigate((nav) => {
		const now = index();
		const moved = now !== here || nav.from?.url.pathname !== nav.to?.url.pathname;
		here = now;
		if (nav.type === 'enter' || !on()) return;
		if (nav.type === 'popstate') void standAt(left.get(now)?.at ?? 0, left.get(now)?.rows);
		else if (moved) void standAt(0);
	});
}
