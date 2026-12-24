/**
 * view.ts: what a report shows, worked out from what the page holds, the same for the window's page and
 * the phone's: the spending rows and their colours, the table's groups, and the CSV of the open tab.
 */
import { NET_INVESTED } from './labels';
import { monthlyAverage } from './average';
import { savingsRateCsv } from './savings-rate';
import { rupees } from '$lib/register/csv';
import { sectionLabel } from '$lib/modules';
import { OTHER_COLOUR, rankCss } from '$lib/swatches';

/** One row per category or payee; `none` is Uncategorized or No payee (a grey of its own, no rank). */
export interface SpendRow {
	id: string;
	name: string;
	groupId: string;
	groupName: string;
	byMonth: number[];
	totalPaise: number;
	none: boolean;
}
interface ByMonth {
	readonly categories: readonly { categoryId: string; name: string; groupId: string; groupName: string; byMonth: number[]; totalPaise: number }[];
}
interface ByPayee {
	readonly payees: readonly { payeeId: string; name: string; byMonth: number[]; totalPaise: number }[];
}

export function spendRowsOf(byMonth: ByMonth | null, byPayee: ByPayee | null): SpendRow[] {
	if (byPayee)
		return byPayee.payees.map((p) => ({ id: p.payeeId, name: p.name, groupId: '', groupName: '', byMonth: p.byMonth, totalPaise: p.totalPaise, none: p.payeeId === '__no_payee__' }));
	return (byMonth?.categories ?? []).map((c) => ({
		id: c.categoryId,
		name: c.name,
		groupId: c.groupId,
		groupName: c.groupName,
		byMonth: c.byMonth,
		totalPaise: c.totalPaise,
		none: c.categoryId === '__uncategorized__'
	}));
}

const TOP = 7;
export interface SpendSeries {
	id?: string;
	name: string;
	color: string;
	values: number[];
	parts?: { name: string; values: number[] }[];
}
/**
 * The chart's series: the biggest seven and one grey "Other". Colours by rank in this chart (R2 RD8
 * amended: Simplifi's and YNAB's way), so the biggest seven never share a colour; Uncategorized keeps
 * a dark grey of its own (not a swatch, not Other's light grey) and takes no rank.
 */
export function spendSeriesOf(rows: readonly SpendRow[], months: readonly string[]): SpendSeries[] {
	const positive = rows.filter((c) => c.totalPaise > 0);
	const rest = positive.slice(TOP);
	let rank = 0;
	const series: SpendSeries[] = positive.slice(0, TOP).map((c) => ({
		id: c.id,
		name: c.name,
		color: c.none ? 'var(--text-muted)' : rankCss(rank++),
		values: c.byMonth
	}));
	if (rest.length > 0)
		series.push({
			name: 'Other',
			color: OTHER_COLOUR,
			values: months.map((_, i) => rest.reduce((s, c) => s + (c.byMonth[i] ?? 0), 0)),
			parts: rest.map((c) => ({ name: c.name, values: c.byMonth }))
		});
	return series;
}

export interface SpendGroup {
	name: string;
	total: number;
	rows: SpendRow[];
}
/** Table rows grouped by category group (R2 RD1), groups by their total; payees are one list. */
export function spendGroupsOf(rows: readonly SpendRow[]): SpendGroup[] {
	const groups = new Map<string, SpendGroup>();
	for (const c of rows) {
		const g = groups.get(c.groupId) ?? { name: c.groupName, total: 0, rows: [] };
		g.total += c.totalPaise;
		g.rows.push(c);
		groups.set(c.groupId, g);
	}
	return [...groups.values()].sort((a, b) => b.total - a.total);
}

type Cell = string | number | null;
/** Spending as a CSV: by payee, one Payee column in place of Group and Category (R2 RD13). One month:
 *  no month columns or average, as on screen (they'd repeat Total). */
export function spendingCsv(spend: { months: readonly string[]; monthTotals: readonly number[]; totalPaise: number }, rows: readonly SpendRow[], byPayee: boolean, counted: number): Cell[][] {
	const { months } = spend;
	const perMonth = (vals: readonly number[]) => (months.length > 1 ? [...vals.map(rupees), rupees(monthlyAverage(vals, counted))] : []);
	return [
		[...(byPayee ? ['Payee'] : ['Group', 'Category']), ...(months.length > 1 ? [...months, 'Avg / month'] : []), 'Share %', 'Total'],
		...spendGroupsOf(rows).flatMap((g) =>
			g.rows.map((c) => [
				...(byPayee ? [] : [g.name]),
				c.name,
				...perMonth(c.byMonth),
				spend.totalPaise > 0 ? Math.round((c.totalPaise / spend.totalPaise) * 1000) / 10 : null,
				rupees(c.totalPaise)
			])
		),
		['Total', ...(byPayee ? [] : ['']), ...perMonth(spend.monthTotals), 100, rupees(spend.totalPaise)]
	];
}

/** R3 RD16: the same rate as on screen, a plain number; an empty cell without income. */
export function cashflowCsv(cash: {
	bins: readonly { month: string; incomePaise: number; expensePaise: number; netPaise: number; investedPaise: number }[];
	totalIncomePaise: number;
	totalExpensePaise: number;
	netPaise: number;
	totalInvestedPaise: number;
}): Cell[][] {
	return [
		['Month', 'Income', 'Spending', 'Net', 'Saved %', NET_INVESTED],
		...cash.bins.map((b) => [b.month, rupees(b.incomePaise), rupees(b.expensePaise), rupees(b.netPaise), savingsRateCsv(b.incomePaise, b.netPaise), rupees(b.investedPaise)]),
		['Total', rupees(cash.totalIncomePaise), rupees(cash.totalExpensePaise), rupees(cash.netPaise), savingsRateCsv(cash.totalIncomePaise, cash.netPaise), rupees(cash.totalInvestedPaise)]
	];
}

export function netWorthCsv(nw: { dates: readonly string[]; classes: readonly { type: string; values: readonly number[] }[]; netWorth: readonly number[] }): Cell[][] {
	return [
		['Section', ...nw.dates],
		...nw.classes.map((c) => [sectionLabel(c.type), ...c.values.map(rupees)]),
		['Net worth', ...nw.netWorth.map(rupees)],
		['Change', ...nw.netWorth.map((v, i) => (i === 0 ? null : rupees(v - (nw.netWorth[i - 1] ?? 0))))]
	];
}
