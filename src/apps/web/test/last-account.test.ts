import { describe, it, expect } from 'vitest';
import { lastAccount } from '../src/lib/last-account';

const bank = (id: string, more: object = {}) => ({ id, type: 'bank', currency: 'INR', ...more });

describe('the account a first entry on a device starts on', () => {
	it('is your own before a shared one, whatever the names (it opened on the joint account)', () => {
		expect(lastAccount([bank('joint', { shared: true }), bank('own')], 'out', 'INR')).toBe('own');
	});
	it('is in the base currency before a foreign one, a shared one when there is no other', () => {
		expect(lastAccount([bank('usd', { currency: 'USD' }), bank('joint', { shared: true })], 'out', 'INR')).toBe('joint');
		expect(lastAccount([bank('usd', { currency: 'USD' })], 'out', 'INR')).toBe('usd');
		expect(lastAccount([], 'out', 'INR')).toBe('');
	});
});
