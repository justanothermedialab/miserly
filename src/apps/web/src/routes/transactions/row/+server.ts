/** The phone's form: one transaction, read fresh as it is tapped. */
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDb } from '$lib/server/db/instance';
import { rowForEdit } from '$lib/server/edit-row';
import { AccountNotFoundError } from '$lib/server/transactions';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) throw error(401, 'Not signed in');
	try {
		return json(await rowForEdit(getDb(), locals.user.id, url.searchParams.get('id') ?? ''));
	} catch (err) {
		if (err instanceof AccountNotFoundError) throw error(404, 'Not found');
		throw err;
	}
};
