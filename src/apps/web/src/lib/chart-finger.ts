/**
 * chart-finger.ts: a chart's label under a finger. A browser ties a touch to the thing it first landed on, so the
 * other points never heard that the finger had reached them: the label stayed on the first month, and went when the
 * finger lifted. Here the touch is let go, so each point is entered as with a mouse; the label stays after a tap,
 * until a tap elsewhere or a scroll. A mouse leaving the chart closes it, as before.
 */
export function chartFinger(node: HTMLElement, close: () => void) {
	const finger = (e: PointerEvent) => e.pointerType !== 'mouse';
	const down = (e: PointerEvent) => {
		const at = e.target as Element;
		if (finger(e) && at.hasPointerCapture?.(e.pointerId)) at.releasePointerCapture(e.pointerId);
	};
	const leave = (e: PointerEvent) => void (finger(e) || close());
	const outside = (e: PointerEvent) => void (node.contains(e.target as Node) || close());
	// Up and down still scrolls the page; across is the chart's.
	node.style.touchAction = 'pan-y';
	node.addEventListener('pointerdown', down);
	node.addEventListener('pointerleave', leave);
	node.addEventListener('pointercancel', close);
	document.addEventListener('pointerdown', outside, true);
	return {
		destroy() {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointerleave', leave);
			node.removeEventListener('pointercancel', close);
			document.removeEventListener('pointerdown', outside, true);
		}
	};
}
