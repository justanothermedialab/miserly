/** reports-view.test.ts: a report's rows, colours, groups and CSV (the window and the phone share them), and its dates in words. */
import { describe, expect, it } from 'vitest';
import { cashflowCsv, netWorthCsv, spendGroupsOf, spendRowsOf, spendSeriesOf, spendingCsv } from '../src/lib/reports/view';
import { inMonth, monthWords, periodWords, spanWords } from '../src/lib/reports/words';

const cat = (id: string, groupId: string, byMonth: number[]) => ({ categoryId: id, name: id, groupId, groupName: groupId.toUpperCase(), byMonth, totalPaise: byMonth.reduce((a, b) => a + b, 0) });
const months = ['2026-09', '2026-10'];
const rows = spendRowsOf({ categories: [cat('a', 'g1', [900, 100]), cat('__uncategorized__', 'u', [400, 100]), ...['b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id, i) => cat(id, 'g2', [90 - i * 10, 0])), cat('refund', 'g1', [-50, 0])] }, null);

describe('spending', () => {
	it('gives the biggest seven a colour each and puts the rest in Other', () => {
		const s = spendSeriesOf(rows, months);
		expect(s.map((x) => x.name)).toEqual(['a', '__uncategorized__', 'b', 'c', 'd', 'e', 'f', 'Other']);
		expect(new Set(s.map((x) => x.color)).size).toBe(8);
		expect(s[1]!.color).toBe('var(--text-muted)');
		expect(s.at(-1)!.values).toEqual([70, 0]); // g 40 and h 30; a refund isn't drawn
	});
	it('groups by total, largest first', () => {
		expect(spendGroupsOf(rows).map((g) => [g.name, g.total])).toEqual([['G1', 950], ['U', 500], ['G2', 420]]);
	});
	it('exports what the table shows, with an average that leaves the running month out', () => {
		const csv = spendingCsv({ months, monthTotals: [1000, 200], totalPaise: 1200 }, rows.slice(0, 1), false, 1);
		expect(csv).toEqual([['Group', 'Category', '2026-09', '2026-10', 'Avg / month', 'Share %', 'Total'], ['G1', 'a', 9, 1, 9, 83.3, 10], ['Total', '', 10, 2, 10, 100, 12]]);
		expect(spendingCsv({ months: ['2026-10'], monthTotals: [100], totalPaise: 100 }, [{ ...rows[0]!, byMonth: [100], totalPaise: 100 }], true, 1)).toEqual([['Payee', 'Share %', 'Total'], ['a', 100, 1], ['Total', 100, 1]]);
	});
});

it('income and net worth export their own tables', () => {
	const bin = { month: '2026-10', incomePaise: 1000, expensePaise: 250, netPaise: 750, investedPaise: 0 };
	expect(cashflowCsv({ bins: [bin], totalIncomePaise: 1000, totalExpensePaise: 250, netPaise: 750, totalInvestedPaise: 0 })[1]).toEqual(['2026-10', 10, 2.5, 7.5, 75, 0]);
	expect(netWorthCsv({ dates: ['2026-09-30', '2026-10-14'], classes: [{ type: 'bank', values: [100, 300] }], netWorth: [100, 300] }).at(-1)).toEqual(['Change', null, 2]);
});

describe('dates in words', () => {
	const today = '2026-10-14';
	it('names the year only when it is another', () => {
		expect(periodWords('2026-05-01', today, today)).toBe('1 May to 14 October');
		expect(periodWords('2026-10-01', today, today)).toBe('1 to 14 October');
		expect(periodWords(today, today, today)).toBe('14 October');
		expect(periodWords('2025-11-01', today, today)).toBe('1 November 2025 to 14 October');
		expect(periodWords('2025-04-01', '2025-12-31', today)).toBe('1 April to 31 December 2025');
		expect(monthWords('2025-10', today)).toBe('October 2025');
		expect(spanWords('2026-05', '2026-09', today)).toBe('May to September');
		expect(spanWords('2025-11', '2026-09', today)).toBe('November 2025 to September');
	});
	it('says how far a running month has got', () => {
		expect(inMonth('2026-10', today)).toBe('in October, to the 14th');
		expect(inMonth('2026-09', today)).toBe('in September');
		for (const [d, th] of [['01', '1st'], ['02', '2nd'], ['03', '3rd'], ['11', '11th'], ['13', '13th'], ['22', '22nd'], ['31', '31st']]) expect(inMonth('2026-10', `2026-10-${d}`)).toBe(`in October, to the ${th}`);
	});
});
