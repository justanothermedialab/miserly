/**
 * phone-notice.test.ts: the phone's message after a figure was changed (C4 RD10): Undo posts the save's token to
 * the row's account and says it is back; refused by Miserly it says why and stops offering; not reached, it can be tried again.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/forms', () => ({ deserialize: (text: string) => JSON.parse(text), applyAction: async () => {}, enhance: () => {} }));
vi.mock('../../src/lib/phone-refresh', () => ({ refreshInPlace: async () => {} }));
import { phoneNotice } from '../../src/lib/phone-notice.svelte';

const answers = (body: unknown) => vi.fn<(url: string, init: { body: FormData }) => Promise<{ text: () => Promise<string> }>>(async () => ({ text: async () => JSON.stringify(body) }));
const press = async () => {
	phoneNotice.undo!();
	for (let i = 0; i < 8; i++) await Promise.resolve();
};
const change = () => phoneNotice.changed('Saved Swiggy, ₹540.00', 'row', 'acc', { token: 'tok', done: 'Swiggy is back to ₹450.00' });
afterEach(() => {
	phoneNotice.clear();
	vi.unstubAllGlobals();
});

describe('the phone’s Undo of a changed amount', () => {
	it('puts it back, once', async () => {
		const fetch = answers({ type: 'success', data: {} });
		vi.stubGlobal('fetch', fetch);
		change();
		expect(phoneNotice.text).toBe('Saved Swiggy, ₹540.00');
		await press();
		expect(fetch.mock.calls[0]![0]).toBe('/accounts/acc?/undoEdit');
		expect(fetch.mock.calls[0]![1].body.get('token')).toBe('tok');
		expect([phoneNotice.text, phoneNotice.undo]).toEqual(['Swiggy is back to ₹450.00', null]);
	});
	it('refused, it says why and offers it no more', async () => {
		vi.stubGlobal('fetch', answers({ type: 'failure', data: { errors: { _: 'It was changed again since' } } }));
		change();
		await press();
		expect([phoneNotice.text, phoneNotice.undo]).toEqual(['Not undone: it was changed again since', null]);
	});
	it('not reached, it can be tried again', async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
		change();
		await press();
		expect(phoneNotice.text).toBe("Not undone: this phone can't reach Miserly");
		expect(phoneNotice.undo).not.toBeNull();
	});
	it('nothing to undo, no button', () => {
		phoneNotice.changed('Saved Swiggy, ₹540.00', 'row', 'acc', null);
		expect([phoneNotice.text, phoneNotice.undo]).toEqual(['Saved Swiggy, ₹540.00', null]);
	});
});
