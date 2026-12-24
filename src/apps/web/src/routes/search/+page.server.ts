/** Search on a phone (the window's is in its title bar). The rows come from All transactions' own endpoint. */
import { redirect } from '@sveltejs/kit';
import { formatDate, today } from '@miserly/core';
import { appClock } from '$lib/server/clock';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) throw redirect(303, '/signin');
	return { todayIso: formatDate(today(appClock())) };
};
