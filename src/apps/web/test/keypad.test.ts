/** keypad.test.ts: the phone's keys: the text typed, the paise it means, and a transfer's two amounts. */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { otherAmount, paiseOf, plainAmount, pressKey, rateText, typedMoney } from '../src/lib/keypad';
import { boundMoney, DEFAULT_PREFS } from '../src/lib/format-context';

const type = (keys: string[], decimals = 2) => keys.reduce((t, k) => pressKey(t, k, decimals), '');

describe('pressKey', () => {
	it('types digits, one point, and two decimals at most', () => {
		expect(type(['4', '5', '0'])).toBe('450');
		expect(type(['0', '0', '4'])).toBe('4');
		expect(type(['.', '5'])).toBe('0.5');
		expect(type(['4', '.', '.', '5', '0', '9'])).toBe('4.50');
		expect(type(['4', '.', '5', '00'])).toBe('4.50');
		expect(type(['4', '00', 'del', '.', 'del'])).toBe('40');
		expect(type(['del'])).toBe('');
		expect(type(['8', '3', '.', '6', '0', '1', '2'], 6)).toBe('83.6012');
	});
	it('stops at eleven whole digits', () => {
		expect(type(Array(20).fill('9') as string[])).toBe('9'.repeat(11));
	});
	it('whatever is pressed, the paise are whole and what is posted reads back the same', () => {
		fc.assert(
			fc.property(fc.array(fc.constantFrom('0', '1', '5', '9', '00', '.', 'del'), { maxLength: 30 }), (keys) => {
				const paise = paiseOf(type(keys));
				expect(Number.isSafeInteger(paise)).toBe(true);
				expect(paiseOf(plainAmount(paise))).toBe(paise);
			})
		);
	});
});

describe('typedMoney', () => {
	it('shows only the decimals typed so far, in the person’s own grouping', () => {
		const m = boundMoney(DEFAULT_PREFS);
		expect(typedMoney(m, '', 'INR')).toBe('₹0');
		expect(typedMoney(m, '1234567', 'INR')).toBe('₹12,34,567');
		expect(typedMoney(m, '450.', 'INR')).toBe('₹450.');
		expect(typedMoney(m, '450.5', 'INR')).toBe('₹450.5');
	});
});

describe('a transfer across currencies', () => {
	it('the rate gives the other amount, quoted either way round', () => {
		expect(otherAmount(5_000_000, '83.60', 'here')).toBe(59_809); // ₹50,000 at ₹83.60 for $1
		expect(otherAmount(59_809, '83.60', 'there')).toBe(5_000_032); // $598.09 the other way
		expect(otherAmount(0, '83.60', 'here')).toBeNull();
		expect(otherAmount(100, '', 'here')).toBeNull();
		expect(otherAmount(100, '0.', 'here')).toBeNull();
	});
	it('the two amounts give the rate', () => {
		expect(rateText(5_000_000, 59_809, 'here')).toBe('83.60');
		expect(rateText(59_809, 5_000_000, 'there')).toBe('83.60');
		expect(rateText(100, 8_360, 'here')).toBe('0.011962');
	});
});
