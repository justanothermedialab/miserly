/**
 * phone-refresh.ts: read the page again without the phone losing its place. A long list comes back a page
 * at a time, so for a moment it is shorter than where the person had scrolled to; its height is held
 * until the rows are back.
 */
import { invalidateAll } from '$app/navigation';
import { historySettled } from './phone-history.svelte';

const pane = () => document.getElementById('app-content');

export async function refreshInPlace(): Promise<void> {
	await historySettled(); // A reload running while the history moves is dropped.
	const main = pane();
	if (!main || main.scrollTop < 1) return invalidateAll();
	const [at, peg] = [main.scrollTop, document.createElement('div')];
	// The row at the top of the screen, and where it stands: rows off screen have only an estimated height.
	const top = main.getBoundingClientRect().top;
	const row = [...main.querySelectorAll<HTMLElement>('[data-txrow]')].find((e) => e.getBoundingClientRect().top >= top);
	const stood = row?.getBoundingClientRect().top ?? 0;
	peg.style.cssText = `position:absolute;left:0;top:${main.scrollHeight - 1}px;width:1px;height:1px;visibility:hidden`;
	main.style.overflowAnchor = 'none';
	main.append(peg);
	try {
		await invalidateAll();
		const end = Date.now() + 3000;
		const height = () => Math.max(0, ...[...main.children].filter((e) => e !== peg).map((e) => (e as HTMLElement).offsetTop + (e as HTMLElement).offsetHeight));
		while (height() < at + main.clientHeight && document.querySelector('[data-phone-list] [data-more]') && Date.now() < end) await new Promise((r) => requestAnimationFrame(r));
		main.scrollTop = at;
		for (let i = 0; row && i < 3; i++) {
			const now = main.querySelector<HTMLElement>(`[data-txrow="${CSS.escape(row.dataset.txrow!)}"]`);
			if (!now) break; // Deleted, or its date took it elsewhere.
			const off = now.getBoundingClientRect().top - stood;
			if (Math.abs(off) < 1 || Math.abs(off) > main.clientHeight * 2) break;
			main.scrollTop += off;
			await new Promise((r) => requestAnimationFrame(r));
		}
	} finally {
		peg.remove();
		main.style.overflowAnchor = '';
	}
}

/** Away for less than this, nothing much can have changed. */
const AWAY = 10_000;

/** The figures are read again when the page comes back to the front, never with a form or a menu open. */
export function refreshOnReturn(wanted: () => boolean): () => void {
	let left = 0;
	const seen = async () => {
		if (document.hidden) return void (left = Date.now());
		const away = left === 0 ? 0 : Date.now() - left;
		left = 0;
		if (away < AWAY || !wanted() || document.querySelector('[role=dialog], [role=alertdialog], [role=menu], [role=listbox]')) return;
		try {
			// A page that can't be read becomes an error page: ask first whether Miserly answers.
			await fetch('/capture/lists', { cache: 'no-store' });
		} catch {
			return;
		}
		if (!document.querySelector('[role=dialog]')) await refreshInPlace();
	};
	document.addEventListener('visibilitychange', seen);
	return () => document.removeEventListener('visibilitychange', seen);
}
