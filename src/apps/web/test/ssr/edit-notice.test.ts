/**
 * edit-notice.test.ts: the window's Undo message (C4 RD10): it says when the figure is back, or why it isn't,
 * never talks over a newer change, and one click can't undo twice.
 */
import { describe, expect, it, vi } from 'vitest';
import { editNotice } from '../../src/lib/edit-notice.svelte';

const offer = (undo: () => Promise<string | null>) => editNotice.show('Swiggy changed from ₹450.00 to ₹540.00', 'Swiggy is back to ₹450.00', undo);

describe('the Undo message', () => {
	it('says it is back, and offers nothing more', async () => {
		offer(async () => null);
		expect(editNotice.now?.text).toBe('Swiggy changed from ₹450.00 to ₹540.00.');
		await editNotice.undo();
		expect(editNotice.now).toEqual({ text: 'Swiggy is back to ₹450.00.' });
	});
	it('says why not', async () => {
		offer(async () => 'It was changed again since');
		await editNotice.undo();
		expect(editNotice.now).toEqual({ text: 'Not undone: it was changed again since.', bad: true });
		offer(() => Promise.reject(new Error('offline')));
		await editNotice.undo();
		expect(editNotice.now?.text).toBe("Not undone: the app didn't answer. Try again.");
		expect(editNotice.busy).toBe(false);
	});
	it('a double click undoes once, and a change saved meanwhile keeps its own message', async () => {
		let finish!: (v: null) => void;
		const undo = vi.fn(() => new Promise<null>((ok) => (finish = ok)));
		offer(undo);
		const first = editNotice.undo();
		await editNotice.undo();
		expect(undo).toHaveBeenCalledTimes(1);
		editNotice.show('Zepto changed from ₹1.00 to ₹2.00', '', async () => null);
		finish(null);
		await first;
		expect(editNotice.now?.text).toBe('Zepto changed from ₹1.00 to ₹2.00.');
	});
});
