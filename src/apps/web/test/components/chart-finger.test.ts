import { describe, expect, it, vi } from 'vitest';
import { chartFinger } from '../../src/lib/chart-finger';

const send = (at: EventTarget, type: string, pointerType: string) => {
	const e = new Event(type, { bubbles: type !== 'pointerleave' });
	Object.assign(e, { pointerType, pointerId: 1 });
	at.dispatchEvent(e);
};
const setUp = () => {
	const node = document.createElement('div');
	const point = node.appendChild(document.createElement('div'));
	document.body.append(node);
	const release = vi.fn();
	Object.assign(point, { hasPointerCapture: () => true, releasePointerCapture: release });
	const close = vi.fn();
	return { node, point, release, close, off: chartFinger(node, close).destroy };
};

describe('a chart under a finger', () => {
	it('lets the touch go, so the next point hears of it, and keeps the label when the finger lifts', () => {
		const { node, point, release, close, off } = setUp();
		send(point, 'pointerdown', 'touch');
		expect(release).toHaveBeenCalledWith(1);
		send(node, 'pointerleave', 'touch');
		expect(close).not.toHaveBeenCalled();
		send(document.body, 'pointerdown', 'touch');
		expect(close).toHaveBeenCalledTimes(1);
		off();
	});
	it('closes on a scroll, and when a mouse leaves; a mouse keeps what it holds', () => {
		const { node, point, release, close, off } = setUp();
		send(point, 'pointerdown', 'mouse');
		expect(release).not.toHaveBeenCalled();
		send(node, 'pointerleave', 'mouse');
		send(point, 'pointercancel', 'touch');
		expect(close).toHaveBeenCalledTimes(2);
		off();
		send(document.body, 'pointerdown', 'mouse');
		expect(close).toHaveBeenCalledTimes(2);
	});
});
