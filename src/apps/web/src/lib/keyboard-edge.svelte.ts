/**
 * keyboard-edge.svelte.ts: how much of the top and bottom of the screen is covered while a phone's
 * keyboard is open. An iPhone doesn't shrink the page for its keyboard, so what must stay above it
 * (a sheet, the search box) follows the part of the screen that shows.
 */
export function keyboardEdge(on: () => boolean): { readonly top: number; readonly bottom: number } {
	let edge = $state({ top: 0, bottom: 0 });
	$effect(() => {
		const vv = window.visualViewport;
		if (!on() || !vv) return;
		const fit = () => {
			if (vv.scale === 1) edge = { top: vv.offsetTop, bottom: Math.max(0, innerHeight - vv.offsetTop - vv.height) };
		};
		fit();
		vv.addEventListener('resize', fit);
		vv.addEventListener('scroll', fit);
		return () => {
			vv.removeEventListener('resize', fit);
			vv.removeEventListener('scroll', fit);
		};
	});
	return {
		get top() {
			return edge.top;
		},
		get bottom() {
			return edge.bottom;
		}
	};
}
