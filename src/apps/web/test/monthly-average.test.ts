import { describe, it, expect } from 'vitest';
import { averagedMonths, monthlyAverage } from '../src/lib/reports/average';

describe('the monthly average (R2 RD14)', () => {
	const six = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
	it('leaves out the month still running', () => {
		expect(averagedMonths(six, '2026-10-14')).toBe(5);
		expect(monthlyAverage([100, 200, 300, 400, 500, 20], 5)).toBe(300);
	});
	it('counts the month on its last day, leap February included', () => {
		expect(averagedMonths(six, '2026-10-31')).toBe(6);
		expect(averagedMonths(['2028-01', '2028-02'], '2028-02-28')).toBe(1);
		expect(averagedMonths(['2028-01', '2028-02'], '2028-02-29')).toBe(2);
	});
	it('counts every month of a range that has ended', () => {
		expect(averagedMonths(six.slice(0, 3), '2026-10-14')).toBe(3);
	});
	it('one month is itself, and nothing is zero', () => {
		expect(averagedMonths(['2026-10'], '2026-10-14')).toBe(1);
		expect(averagedMonths([], '2026-10-14')).toBe(0);
		expect(monthlyAverage([], 0)).toBe(0);
	});
	it('rounds to the paisa, refunds included', () => {
		expect(monthlyAverage([100, 100, 101], 3)).toBe(100);
		expect(monthlyAverage([-50, 0], 2)).toBe(-25);
	});
});
