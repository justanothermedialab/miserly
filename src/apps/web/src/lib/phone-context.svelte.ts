/**
 * Whether the phone layout is on, for a component that must choose (a list draws rows or a table, never
 * both). Styles use the `phone:` variant instead. The first draw follows the cookie app.html writes, so
 * the server's page is the right one at once; after that, the screen's own width.
 */
import { getContext, onMount, setContext } from 'svelte';
import { PHONE_QUERY } from './phone';

const KEY = Symbol('phone');
export const PHONE_COOKIE = 'miserly_phone';

export function setPhoneContext(fromCookie: boolean): void {
	let on = $state(fromCookie);
	onMount(() => {
		const mq = matchMedia(PHONE_QUERY);
		const read = () => {
			on = mq.matches;
			document.cookie = `${PHONE_COOKIE}=${on ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
		};
		read();
		mq.addEventListener('change', read);
		return () => mq.removeEventListener('change', read);
	});
	setContext(KEY, {
		get current() {
			return on;
		}
	});
}

export const usePhone = (): { readonly current: boolean } => getContext(KEY) ?? { current: false };
