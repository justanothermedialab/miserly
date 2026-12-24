/**
 * phone-page.ts: what the title bar asks of the page under it. A page's Filter and its dots are drawn in
 * the bar (PhoneBar), and done by the page.
 */
import { onMount } from 'svelte';

export type PageAct = 'filter' | 'export' | 'select' | 'edit' | 'share' | 'reopen' | 'category' | 'group' | 'hidden' | 'payee';
const EVENT = 'miserly:page';

export const askPage = (what: PageAct): void => void window.dispatchEvent(new CustomEvent(EVENT, { detail: what }));

/** For a page: does what the bar asks, while it is open. */
export function onPageAct(run: Partial<Record<PageAct, () => void>>): void {
	onMount(() => {
		const heard = (e: Event) => run[(e as CustomEvent<PageAct>).detail]?.();
		window.addEventListener(EVENT, heard);
		return () => window.removeEventListener(EVENT, heard);
	});
}
