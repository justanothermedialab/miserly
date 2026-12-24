/**
 * All transactions' next page: the rows after `after` (newest first), with the same search and filter,
 * as the person scrolls. Viewer-scoped as the page is (`activityPage` reads only the viewer's open
 * visible accounts).
 */
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDb } from '$lib/server/db/instance';
import { activityPage } from '$lib/server/dashboard';
import { cursorText, parseCursor } from '$lib/server/feed-order';
import { pageSize } from '$lib/list-pages';
import { readFilter } from '$lib/tx-filter';

export const GET: RequestHandler = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) throw error(401, 'Not signed in');
	const after = parseCursor(url.searchParams.get('after'));
	if (url.searchParams.has('after') && !after) throw error(400, 'Bad cursor');
	const q = url.searchParams.get('q')?.trim() ?? '';
	const filter = readFilter(url.searchParams);
	// Filter's button says how many it would show.
	if (url.searchParams.has('count')) return json({ count: (await activityPage(getDb(), user.id, { limit: 0, filter, countOnly: true })).total ?? 0 });
	const page = await activityPage(getDb(), user.id, { limit: pageSize(url), q: q || undefined, after, filter });
	return json({ rows: page.rows, next: page.next ? cursorText(page.next) : null });
};
