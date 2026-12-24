import { describe, expect, it } from 'vitest';
import { reopenedWords } from '../src/lib/reopen-words';
import { noPayeeName } from '../src/lib/row-name';
import { restOf, shareQuestion, sharedNow, stopQuestion } from '../src/lib/share-words';
import { MODULE_PROFILES, nameExample } from '../src/lib/modules';

const money = (p: number) => `₹${(p / 100).toFixed(2)}`;
describe('the words of 23 December 2026', () => {
	it('sharing says what changes, and the split that comes with it', () => {
		expect(shareQuestion('Bob', { people: 2, stated: false })).toBe("Bob can view and edit transactions from today. Bob will see the balance, but not older transactions. You'll split it 50/50.");
		expect(shareQuestion('Carol', { people: 3, stated: true })).toContain('Carol starts at 0%');
		expect([sharedNow('Bob', { people: 2, stated: false }), sharedNow('Carol', { people: 3, stated: false }), sharedNow('Carol', { people: 3, stated: true })]).toEqual(['Shared with Bob. You split it 50/50.', 'Shared with Carol. You all have equal parts.', 'Shared with Carol.']);
		expect([stopQuestion('Bob', true), stopQuestion('Bob', false)]).toEqual(["Bob won't see new transactions. Older ones stay visible but can't be edited.", 'Bob will lose access to this account.']);
	});
	it('one of two parts gives the other', () => {
		expect(['70', '33.33', '100', '0', '101', '7.', '', 'x', '70%'].map(restOf)).toEqual(['30', '66.67', '0', '100', null, null, null, null, '30']);
	});
	it('reopening says where the money went', () => {
		expect(reopenedWords(null, money)).toBe('Account reopened.');
		expect(reopenedWords({ amountPaise: -12_400_00, how: 'transfer', other: 'HDFC Salary' }, money)).toBe('Account reopened. The balance is ₹0 because ₹12400 was moved to HDFC Salary. Delete that transfer to bring it back.');
		expect(reopenedWords({ amountPaise: -12_400_00, how: 'adjustment', other: null }, money)).toBe('Account reopened. The balance is ₹0 because ₹12400 was written off. Delete that entry to bring it back.');
		expect(reopenedWords({ amountPaise: 3_000_50, how: 'transfer', other: 'HDFC Salary' }, money)).toBe('Account reopened. The balance is ₹0 because ₹3000.50 was paid from HDFC Salary. Delete that transfer to undo it.');
	});
	it('a row with no payee is named by what it is', () => {
		const adj = 'sys-balance-adjustment';
		expect([noPayeeName({ categoryId: adj, amountPaise: -5, notes: null }), noPayeeName({ categoryId: adj, amountPaise: 5, notes: null }), noPayeeName({ categoryId: adj, amountPaise: -5, notes: 'Reconciliation balance adjustment' }), noPayeeName({ categoryId: 'x', amountPaise: -5, notes: null })]).toEqual(['Written off', 'Adjustment', 'Adjustment', 'No payee']);
	});
	it('every type but a bank account has its own example name', () => {
		const said = MODULE_PROFILES.filter((p) => p.type !== 'bank' && p.type !== 'eps').map((p) => nameExample(p.type));
		expect(said).not.toContain('e.g. HDFC savings');
		expect([nameExample('loan', 'Home loan'), nameExample('bank')]).toEqual(['e.g. SBI home loan', 'e.g. HDFC savings']);
	});
});
