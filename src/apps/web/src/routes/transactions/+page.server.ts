/**
 * /transactions — All transactions (D4 RD6): every visible account's
 * rows in one list, newest first by (date, sequence), with search and an Account column.
 * Linked from the sidebar and from recent activity's "View all". It reads the D4 feed
 * (`recentActivity`), so it is viewer-scoped through `accountsVisibleTo` and a transfer is
 * one "A → B" row, never two legs.
 *
 * ACTUAL-PARITY #5: it edits in place and adds rows, as Actual's All accounts. The first page of
 * rows comes with the page and the rest by pages as the person scrolls (`rows/+server.ts`);
 * the page draws only the rows in view. A cell's edit and a new row post to the
 * row's own account (`/accounts/<id>?/editTx`, `?/addTransaction`, which check visibility), and
 * the selection's Delete and Set category post here (`bulkUpdate` checks every id). The Account
 * cell moves a row to another account (`moveTx`, as Actual's All accounts).
 */
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db/instance';
import { activityPage } from '$lib/server/dashboard';
import { cursorText } from '$lib/server/feed-order';
import { firstPageSize } from '$lib/list-pages';
import { readFilter } from '$lib/tx-filter';
import { formatDate, today } from '@miserly/core';
import { appClock, wrongYear } from '$lib/server/clock';
import { rateWeights } from '$lib/server/rates';
import {
	bulkUpdate,
	restoreTransactions,
	restoreCategories,
	moveTransaction,
	AccountNotFoundError,
	ClosedAccountError,
	InvalidCategoryError,
	MoveTransactionError,
	StaleEditError,
	TransferCategoryError,
	TransferEditError,
	type BulkAction
} from '$lib/server/transactions';
import { saveRow } from '$lib/server/edit-row';
import { undoable } from '$lib/server/edit-undo';
import { isRealDate } from '$lib/dates';
import { textProblem } from '$lib/text-limits';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) throw redirect(303, '/signin');

	const db = getDb();
	const q = url.searchParams.get('q')?.trim() ?? '';
	const n = firstPageSize(url);
	const filter = readFilter(url.searchParams);
	const page = await activityPage(db, user.id, { limit: n, q: q || undefined, filter });
	// Accounts, payees and categories come from the layout (Quick add's lists, the same ones): a
	// save reloads the layout alone and they stay current.
	return {
		q,
		// The phone's Filter, in the address so Back and a reload keep it.
		filter,
		// The app's today, for the phone's day headings.
		todayIso: formatDate(today(appClock())),
		rows: page.rows,
		weights: rateWeights(db.db),
		// Where the next page starts (the scroll asks `rows?after=`), null when this is all.
		next: page.next ? cursorText(page.next) : null
	};
};

export const actions: Actions = {
	/** The phone's form: every changed field of one row, saved together or not at all. Only what
	 *  changed is posted (`otherId` or `payee`, `amountPaise` signed). */
	saveTx: async ({ request, locals }) => {
		const user = locals.user;
		if (!user) throw redirect(303, '/signin');
		const form = await request.formData();
		const get = (k: string): string | undefined => (form.has(k) ? String(form.get(k)).trim() : undefined);
		const [amount, date, payee, notes, categoryId] = [get('amountPaise'), get('date'), get('payee'), get('notes'), get('categoryId')];
		const errors: Record<string, string> = {};
		const amountPaise = amount === undefined ? undefined : Number(amount);
		if (amount !== undefined && (!/^-?\d{1,15}$/u.test(amount) || amountPaise === 0)) errors.amount = 'Enter an amount';
		const dateProblem = date === undefined ? null : isRealDate(date) ? wrongYear(date) : 'Enter a valid date';
		if (dateProblem) errors.date = dateProblem;
		const payeeProblem = payee ? textProblem(payee, 'payee') : null;
		if (payeeProblem) errors.payee = payeeProblem;
		const notesProblem = notes ? textProblem(notes, 'note') : null;
		if (notesProblem) errors.notes = notesProblem;
		if (Object.keys(errors).length > 0) return fail(400, { errors });
		const refuse = (field: string, err: Error) => fail(400, { errors: { [field]: err.message } as Record<string, string> });
		const change = { accountId: get('accountId') || undefined, otherId: get('otherId') || undefined, payee, date, amountPaise, notes, categoryId: categoryId === undefined ? undefined : categoryId || null };
		try {
			const id = get('txId') ?? '';
			const { undo } = await undoable(getDb(), user.id, id, () => saveRow(getDb(), { userId: user.id }, id, change, get('expectedUpdatedAt') ?? ''));
			return { saved: true, undo };
		} catch (err) {
			if (err instanceof AccountNotFoundError) throw error(404, 'Not found');
			if (err instanceof StaleEditError) return fail(409, { errors: { _: err.message } as Record<string, string> });
			if (err instanceof InvalidCategoryError || err instanceof TransferCategoryError) return refuse('category', err);
			if (err instanceof MoveTransactionError) return refuse('account', err);
			if (err instanceof TransferEditError || err instanceof ClosedAccountError) return refuse('_', err);
			throw err;
		}
	},
	/** The selection's Delete and Set category (the register's bulk action, any visible rows). */
	bulkTx: async ({ request, locals }) => {
		const user = locals.user;
		if (!user) throw redirect(303, '/signin');
		const form = await request.formData();
		const ids = form.getAll('ids').map(String).filter(Boolean);
		const op = String(form.get('op') ?? '');
		let action: BulkAction;
		if (op === 'delete') action = { kind: 'delete' };
		else if (op === 'setCategory') action = { kind: 'setCategory', categoryId: String(form.get('categoryId') ?? '') || null };
		else return fail(400, { errors: { _: 'Unknown bulk action' } });
		try {
			const res = await bulkUpdate(getDb(), { userId: user.id }, ids, action);
			return { bulked: true, op, ...res, setTo: action.kind === 'setCategory' ? action.categoryId : null };
		} catch (err) {
			if (err instanceof InvalidCategoryError) return fail(400, { errors: { _: err.message } });
			throw err;
		}
	},
	/** The Account cell: move a row to another account. */
	moveTx: async ({ request, locals }) => {
		const user = locals.user;
		if (!user) throw redirect(303, '/signin');
		const form = await request.formData();
		try {
			await moveTransaction(getDb(), { userId: user.id }, String(form.get('txId') ?? ''), String(form.get('accountId') ?? ''), String(form.get('updatedAt') ?? ''));
			return { moved: true };
		} catch (err) {
			if (err instanceof AccountNotFoundError) throw error(404, 'Not found');
			if (err instanceof StaleEditError) return fail(409, { errors: { _: 'This row changed since the page loaded. Try again.' } });
			if (err instanceof ClosedAccountError) return fail(400, { errors: { _: "A closed account's rows don't move" } });
			if (err instanceof MoveTransactionError || err instanceof TransferEditError) return fail(400, { errors: { _: err.message } });
			throw err;
		}
	},
	/** Undo of a selection's Set category: each row's own category back. */
	restoreCategoriesTx: async ({ request, locals }) => {
		const user = locals.user;
		if (!user) throw redirect(303, '/signin');
		const form = await request.formData();
		const was = form.getAll('was').map(String);
		const previous = form.getAll('ids').map((id, i) => ({ id: String(id), categoryId: was[i] || null }));
		const { restored } = await restoreCategories(getDb(), { userId: user.id }, String(form.get('setTo') ?? '') || null, previous);
		return { restored: true, restoredCount: restored };
	},

	/** Undo of a selection's Delete. */
	restoreBulkTx: async ({ request, locals }) => {
		const user = locals.user;
		if (!user) throw redirect(303, '/signin');
		const ids = (await request.formData()).getAll('ids').map(String).filter(Boolean);
		try {
			const { restored } = await restoreTransactions(getDb(), { userId: user.id }, ids);
			return { restored: true, restoredCount: restored };
		} catch (err) {
			if (err instanceof AccountNotFoundError) throw error(404, 'Not found');
			if (err instanceof ClosedAccountError) return fail(400, { errors: { _: err.message } });
			throw err;
		}
	}
};
