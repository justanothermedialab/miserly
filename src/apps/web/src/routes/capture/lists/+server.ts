/** The phone's Add: the latest payees and each account's balance, for its two lists. */
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDb } from '$lib/server/db/instance';
import { captureLists } from '$lib/server/capture-lists';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) throw error(401, 'Not signed in');
	return json(await captureLists(getDb(), locals.user.id));
};
