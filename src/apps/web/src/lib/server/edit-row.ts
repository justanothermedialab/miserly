/**
 * edit-row.ts: the phone's form for one transaction. It reads the row fresh, through the register's own
 * read (`registerView`, so a row the member can't see is the same not-found as a made-up id, P0), and
 * saves whatever changed as one: moving it, its payee, then the rest, by the services the window's cells
 * use. If any part is refused, none of it is kept.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from './db/client';
import * as schema from './db/schema';
import type { EditRow, RowChange } from '$lib/phone-edit';
import { AccountNotFoundError, TransferEditError, moveTransaction, registerView, setTransferAccount, transferToPayee, updateTransaction } from './transactions';
import { canWriteOn, sharesFor } from './visibility';

export async function rowForEdit(database: Db, userId: string, id: string): Promise<EditRow> {
	const { db } = database;
	const tx = db.select().from(schema.transactions).where(and(eq(schema.transactions.id, id), isNull(schema.transactions.deletedAt))).get();
	if (!tx) throw new AccountNotFoundError();
	const view = await registerView(database, userId, tx.accountId, { from: tx.date });
	const r = view.rows.find((x) => x.id === id);
	if (!r) throw new AccountNotFoundError();

	let transfer: EditRow['transfer'] = null;
	if (r.transferPartnerId !== null) {
		const who = r.enteredByName ?? r.enteredByUsername ?? 'another account';
		const other = r.counterpartAccountId === null ? undefined : db.select({ status: schema.accounts.status }).from(schema.accounts).where(eq(schema.accounts.id, r.counterpartAccountId)).get();
		const otherDate = db.select({ date: schema.transactions.date }).from(schema.transactions).where(eq(schema.transactions.id, r.transferPartnerId)).get()?.date ?? r.date;
		const state = r.partnerLeft !== null ? 'left' : !other || !(await canWriteOn(db, userId, r.counterpartAccountId!, otherDate)) ? 'hidden' : other.status === 'open' ? 'open' : 'closed';
		const foreign = r.counterpartCurrency !== null && r.counterpartCurrency !== view.account.currency;
		transfer = {
			state,
			accountId: r.counterpartAccountId,
			name: r.partnerLeft ?? r.counterpartAccountName ?? who,
			currency: foreign ? r.counterpartCurrency : null,
			amountPaise: foreign ? r.counterpartAmountPaise : null
		};
	}

	const shared = db.select({ id: schema.accountMembers.userId }).from(schema.accountMembers).where(and(eq(schema.accountMembers.accountId, tx.accountId), isNull(schema.accountMembers.deletedAt))).get() !== undefined;
	const shares = shared && view.access.canWrite ? await sharesFor(db, userId, [tx.accountId]) : null;
	const bp = shares?.shareBpOn(tx.accountId, r.date) ?? 10_000;
	return {
		id,
		kind: r.kind,
		date: r.date,
		amountPaise: r.amountPaise,
		account: { id: view.account.id, name: view.account.name, currency: view.account.currency, liability: view.account.liability, open: view.account.status === 'open' },
		canWrite: view.access.canWrite,
		payeeName: r.payeeName,
		categoryId: r.categoryId,
		categoryName: r.categoryName,
		takesCategory: r.takesCategory,
		notes: tx.notes ?? '',
		transfer,
		mark: r.kind === 'valuationMark' ? { targetPaise: r.markTargetPaise ?? r.balancePaise, beforePaise: r.balancePaise - r.amountPaise } : null,
		enteredBy: shared ? (r.enteredByName ?? r.enteredByUsername) : null,
		share: bp === 10_000 ? null : { bp, paise: shares!.partOn(tx.accountId, Math.abs(r.amountPaise), r.date) },
		updatedAt: r.updatedAt
	};
}

/**
 * Save every changed field of one row, or none. The services each open their own transaction; inside a
 * savepoint theirs nest, so one ROLLBACK undoes them all. Nothing here waits on anything but SQLite
 * (its calls answer at once), so no other request runs in between; `edit-row.test.ts` holds that.
 */
export async function saveRow(database: Db, actor: { readonly userId: string }, id: string, change: RowChange, expectedUpdatedAt: string): Promise<void> {
	const { sqlite } = database;
	const row = await rowForEdit(database, actor.userId, id);
	if (row.kind !== 'ordinary') throw new TransferEditError('Use Update value to change the value');
	let token = expectedUpdatedAt;
	sqlite.exec('SAVEPOINT save_row');
	try {
		if (change.accountId !== undefined && change.accountId !== row.account.id) {
			token = (await moveTransaction(database, actor, id, change.accountId, token)).updatedAt;
		}
		if (change.otherId !== undefined) {
			token = (await setTransferAccount(database, actor, id, change.otherId, token)).updatedAt;
		} else if (change.payee !== undefined && row.transfer !== null) {
			token = (await transferToPayee(database, actor, id, change.payee, token)).updatedAt;
		}
		const { date, amountPaise, categoryId, notes } = change;
		const payeeName = row.transfer === null && change.otherId === undefined ? change.payee : undefined;
		if ([date, amountPaise, categoryId, notes, payeeName].some((x) => x !== undefined)) {
			await updateTransaction(database, actor, id, { date, amountPaise, categoryId, notes, payeeName }, token);
		}
		sqlite.exec('RELEASE save_row');
	} catch (err) {
		sqlite.exec('ROLLBACK TO save_row');
		sqlite.exec('RELEASE save_row');
		throw err;
	}
}
