import { describe, expect, it } from 'vitest';
import { closesFor, othersPart } from '../src/lib/close-shared';

const [ALICE, BOB, CAROL] = [
	{ userId: 'a', displayName: 'Alice', shareBp: 5_000 },
	{ userId: 'b', displayName: 'Bob', shareBp: 5_000 },
	{ userId: 'c', displayName: 'Carol', shareBp: 2_000 }
] as const;
const money = (p: number) => `₹${p / 100}`;

describe('closing a shared account', () => {
	it('names the other person and their part of what is left', () => {
		expect(othersPart([ALICE, BOB], 'a', 10_000_00, money)).toBe("Bob's share is ₹5000 (50%).");
		expect(othersPart([ALICE, BOB], 'b', -3_000_00, money)).toBe("Alice's share is ₹1500 (50%).");
		expect(othersPart([{ ...ALICE, shareBp: 3_000 }, BOB, CAROL], 'a', 100_00, money)).toBe("Bob's share is ₹50 (50%). Carol's share is ₹20 (20%).");
	});
	it('has nothing to say of an account that is only yours, or empty', () => {
		expect([othersPart([ALICE], 'a', 5_00, money), othersPart([ALICE, BOB], 'a', 0, money), closesFor([ALICE], 'a')]).toEqual([null, null, null]);
		expect(othersPart([ALICE, { ...BOB, shareBp: 0 }], 'a', 5_00, money)).toBeNull();
		expect(closesFor([ALICE, BOB, CAROL], 'a')).toBe('This account will close for Bob and Carol too.');
	});
});
