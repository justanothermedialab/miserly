import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { focusFirst } from '../../src/lib/phone-focus';

beforeEach(() => {
	vi.useFakeTimers();
	document.body.innerHTML = '<input id="page"><div data-phone-sheet tabindex="-1"><input id="first"><input id="second"></div>';
});
afterEach(() => {
	vi.useRealTimers();
	document.body.innerHTML = '';
});
const at = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)!;

it('puts the cursor in the first box, also when a field of the page under the sheet had it', () => {
	at('page').focus();
	focusFirst(() => at('first'));
	vi.runAllTimers();
	expect(document.activeElement).toBe(at('first'));
});

it('leaves it in a box the person has already gone to', () => {
	focusFirst(() => at('first'));
	at('second').focus();
	vi.runAllTimers();
	expect(document.activeElement).toBe(at('second'));
});
