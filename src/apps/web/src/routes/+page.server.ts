/**
 * The dashboard (M7; recomposed to the approved mock, D1 RD5 and RD8, D4 RD9).
 * Composes the ONE aggregation service (dashboard.ts) into the D1 headline, D3 net worth over
 * time, D4 recent activity and D2 allocation, plus month-to-date spending against last month
 * (reports.ts, on the R2/R3 spending predicate so the figures reconcile). All viewer-scoped.
 * The timeframe is a URL query param (`?range=`) so switching it re-runs this load server-side.
 * Joint accounts count at the viewer's share (D1 RD12); the Mine / Shared switch is gone.
 * No account list: the sidebar is the account list (D4 RD9).
 */
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/instance';
import { dashboardSummary, netWorthHistory, recentActivity, type Timeframe } from '$lib/server/dashboard';
import { monthToDateSpending, spendingByCategoryByMonth, UNCATEGORIZED_KEY } from '$lib/server/reports';
import { yearStartMonth } from '$lib/server/settings';
import { appClock } from '$lib/server/clock';
import { resolvePeriod } from '$lib/reports/period';
import { PHONE_COOKIE } from '$lib/phone-context.svelte';
import { today } from '@miserly/core';

const TIMEFRAMES: readonly Timeframe[] = ['1M', '3M', '6M', 'YTD', '1Y', 'ALL'];

function parseTimeframe(raw: string | null): Timeframe {
	return TIMEFRAMES.includes(raw as Timeframe) ? (raw as Timeframe) : '1Y';
}

/** This month's categories for the phone's Dashboard, largest first. `rank` is the category's place in
 *  Reports' own six months (its colour there), null for one of its grey "Other". */
async function monthCategories(db: ReturnType<typeof getDb>, userId: string) {
	const by = await spendingByCategoryByMonth(db, userId, resolvePeriod('last6m', today(appClock()), { yearStart: yearStartMonth(db.db) }));
	const last = by.months.length - 1;
	const lead = by.categories.filter((c) => c.totalPaise > 0).slice(0, 7).filter((c) => c.categoryId !== UNCATEGORIZED_KEY);
	const ranks = new Map(lead.map((c, i) => [c.categoryId, i]));
	return by.categories
		.map((c) => ({ id: c.categoryId, name: c.name, paise: c.byMonth[last] ?? 0, rank: ranks.get(c.categoryId) ?? null, none: c.categoryId === UNCATEGORIZED_KEY }))
		.filter((c) => c.paise > 0)
		.sort((a, b) => b.paise - a.paise);
}

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	const user = locals.user;
	if (!user) throw redirect(303, '/signin'); // defense-in-depth; hooks already guarantees this

	const db = getDb();
	const timeframe = parseTimeframe(url.searchParams.get('range'));

	const [summary, history, activity, mtd, byCategory] = await Promise.all([
		dashboardSummary(db, user.id),
		netWorthHistory(db, user.id, timeframe),
		// Up to 30: the page shows 10 or more, as many as fit beside the right column. It never
		// shows a note, so none is read (one long note made the dashboard megabytes).
		recentActivity(db, user.id, 30, undefined, { notes: false }),
		monthToDateSpending(db, user.id),
		cookies.get(PHONE_COOKIE) === '1' ? monthCategories(db, user.id) : null
	]);

	return { summary, history, activity, mtd, monthCategories: byCategory };
};
