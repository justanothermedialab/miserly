/**
 * hasty-tap.ts: a second tap meant for what was there a moment ago. A thumb that doubles a tap, or taps
 * again unsure the first one took, lands on whatever came to that place meanwhile: a digit of the keys
 * sliding up, the next row's button, Undo over the Save it came from. Such a tap does nothing. One on the
 * same thing (a digit twice, the next month) is never held back.
 */
import { phoneNotice } from './phone-notice.svelte';

const NEAR = 40;
const SOON = 400;
/** What takes something away waits longer for a thumb still at work: Undo, over the Save it came from, and the
 *  red buttons (a row tapped twice had its Delete under the second tap). */
const SOON_LOSS = 1000;
const LOSS = '[data-undo], button.text-neg, button.bg-neg';

export function ignoreHasty(on: () => boolean): () => void {
	let last: { at: number; x: number; y: number; what: Element } | null = null;
	let dropping = false;
	const still = (l: NonNullable<typeof last>): boolean => {
		const now = document.elementFromPoint(l.x, l.y);
		return l.what.isConnected && now !== null && l.what.contains(now);
	};
	const stop = (e: Event) => {
		e.stopImmediatePropagation();
		if (e.cancelable) e.preventDefault();
	};
	const down = (e: PointerEvent) => {
		dropping = false;
		if (!on() || !(e.target instanceof Element)) return void (last = null);
		const now = Date.now();
		if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < NEAR && !still(last)) {
			// Over a slow connection the change comes long after the first tap: it counts from the change.
			const since = now - Math.max(last.at, phoneNotice.shownAt);
			if (since < (e.target.closest(LOSS) ? SOON_LOSS : SOON)) {
				dropping = true;
				return stop(e);
			}
		}
		last = { at: now, x: e.clientX, y: e.clientY, what: e.target.closest('button, a, label, input') ?? e.target };
	};
	const rest = (e: Event) => {
		// A screen reader's click has no press before it.
		if (dropping && !(e instanceof MouseEvent && e.type === 'click' && e.detail === 0)) stop(e);
	};
	const REST = ['pointerup', 'mousedown', 'mouseup', 'click', 'contextmenu'] as const;
	window.addEventListener('pointerdown', down, true);
	for (const t of REST) window.addEventListener(t, rest, true);
	return () => {
		window.removeEventListener('pointerdown', down, true);
		for (const t of REST) window.removeEventListener(t, rest, true);
	};
}
