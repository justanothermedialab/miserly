/**
 * phone-history.svelte.ts: the phone's own Back closes what is open over the page (a full sheet, the
 * menu, rows being selected) instead of leaving the page under it. What is open has its own place in the
 * history; Back takes the place away, and it is put back if the thing stayed open (a page inside it
 * closed, or a question was asked). Several can be open, one over another: Back is only for the top one.
 * Whether each has a place is kept here: a reload of the data (a save) empties page.state.
 * To open a page from inside one: close it, `await historySettled()`, then goto. A page that replaced the
 * place itself would count as the page underneath, and Back from it would leave it on the screen.
 */
import { tick, untrack } from 'svelte';
import { pushState } from '$app/navigation';

interface Open {
	readonly isOpen: () => boolean;
	readonly onback: () => void;
}
/** What has a place now, the last one on top. */
const places: Open[] = [];
/** Going back by our own hand: the popstate it makes is nobody's Back. */
let ours = false;
let closing: Promise<void> = Promise.resolve();

/**
 * Resolves once what was just closed has given its place back. SvelteKit drops a reload of the data that
 * is running when the history moves, so a reload that follows a closing waits for this first.
 */
export const historySettled = async (): Promise<void> => {
	await tick();
	await closing;
};

function take(o: Open, at = places.length): void {
	pushState('', { sheet: true });
	places.splice(at, 0, o);
}
/** Things closed at the same moment go back in one step: two quick ones can arrive as a single popstate. */
let owed = 0;
function giveBack(o: Open): void {
	const i = places.indexOf(o);
	if (i < 0) return;
	places.splice(i, 1);
	if (owed++ > 0) return;
	closing = new Promise((done) => {
		queueMicrotask(() => {
			const steps = owed;
			owed = 0;
			ours = true;
			const end = () => {
				ours = false;
				done();
			};
			window.addEventListener('popstate', () => setTimeout(end), { once: true });
			// Nothing may wait for good. A phone that hangs can take over a second to go back, and a step back
			// that came after this would count as the person's own and close what is under it.
			setTimeout(end, 5000);
			history.go(-steps);
		});
	});
}
async function popped(): Promise<void> {
	if (ours) return;
	const top = places.pop();
	if (!top) return;
	const at = places.length;
	top.onback();
	await tick();
	if (top.isOpen()) take(top, at); // Under what it opened just now: a question it asks.
}
let listening = 0;

export function backCloses(isOpen: () => boolean, onback: () => void): void {
	const me: Open = { isOpen, onback };
	const drop = () => {
		const i = places.indexOf(me);
		if (i >= 0) places.splice(i, 1);
	};
	$effect(() => {
		if (isOpen()) untrack(() => !places.includes(me) && take(me));
		else untrack(() => giveBack(me));
	});
	$effect(() => {
		if (listening++ === 0) window.addEventListener('popstate', popped);
		return () => {
			drop(); // The page went, and its places with it.
			if (--listening === 0) window.removeEventListener('popstate', popped);
		};
	});
}
