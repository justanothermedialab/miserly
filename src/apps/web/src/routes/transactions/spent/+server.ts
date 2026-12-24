/**
 * What was spent on each day of a list (the phone's day headings), by the reports' own rule and at the
 * viewer's share; `account` keeps to one account. An account the viewer can't read gives nothing, as a
 * bogus id does (P0).
 */
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isRealDate } from '$lib/dates';
import { getDb } from '$lib/server/db/instance';
import { daySpending } from '$lib/server/reports';

export const GET: RequestHandler = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) throw error(401, 'Not signed in');
	const from = url.searchParams.get('from') ?? '';
	const to = url.searchParams.get('to') ?? '';
	if (!isRealDate(from) || !isRealDate(to)) throw error(400, 'Bad dates');
	return json(await daySpending(getDb(), user.id, { from, to }, url.searchParams.get('account') ?? undefined));
};
