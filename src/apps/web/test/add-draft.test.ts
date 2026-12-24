import { describe, it, expect } from 'vitest';
import { dropDraft, keepDraft, keyedAmount, readDraft, type AddDraft } from '../src/lib/add-draft';

const memory = () => {
	const m = new Map<string, string>();
	return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const DRAFT: AddDraft = { amount: '450.5', out: true, accountId: 'a1', payee: 'Swiggy', toId: '', category: 'c1', ownCategory: true, date: '2026-12-22', notes: 'lunch', received: '', rate: '', byRate: false };

describe('a half-typed transaction on the phone', () => {
	it('comes back as it was typed, until it is dropped', () => {
		const s = memory();
		keepDraft('u1', DRAFT, s);
		expect(readDraft('u1', s)).toEqual(DRAFT);
		dropDraft('u1', s);
		expect(readDraft('u1', s)).toBeNull();
	});
	it('is never shown to another member', () => {
		const s = memory();
		keepDraft('u1', DRAFT, s);
		expect(readDraft('u2', s)).toBeNull();
	});
	it('is left out when it can’t be read', () => {
		const s = memory();
		for (const bad of ['{', '[]', '"x"', JSON.stringify({ ...DRAFT, amount: 5 }), JSON.stringify({ ...DRAFT, amount: '1e9' }), JSON.stringify({ ...DRAFT, date: 'today' }), JSON.stringify({ amount: '5' })]) {
			s.m.set('miserly.phone.addDraft.u1', bad);
			expect(readDraft('u1', s)).toBeNull();
		}
	});
});

describe('an amount carried from the window’s field to the phone’s keys', () => {
	it('is taken as typed, or left out when the keys could not have typed it', () => {
		expect(['1,234.5', ' 450 ', '450.', '', '₹5', '5.123', '-5', '1e9'].map(keyedAmount)).toEqual(['1234.5', '450', '450.', '', '', '', '', '']);
	});
});
