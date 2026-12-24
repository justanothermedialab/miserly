/**
 * edit-undo.ts: Undo for a changed amount and for Update value (C4 RD10). While a save runs, the rows it may
 * change (the row and a transfer's other half) are read before and after it; Undo writes back exactly the
 * columns that differ: a moved row's place in its day too, which a second edit wouldn't give back, and on a
 * holding that place decides the value. The value updates after it work out their gaps again, as after any change.
 *
 * What was there stays on the server, in memory, for the person who made the change; the page holds only a
 * token, so nothing in a request decides what is written. A restart forgets it, and Undo then says so.
 *
 * Refused when any of those columns, or the row itself, has changed since: nothing newer is overwritten. A
 * later change to another column (a note) stays.
 */
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { EditUndo } from '$lib/undo-words';
import type { Db } from './db/client';
import * as schema from './db/schema';
import { reconcileMarks } from './marks';
import { AccountNotFoundError, ClosedAccountError, nextSequenceOn } from './transactions';
import { canWriteOn } from './visibility';

type AppDb = Db['db'];
type Row = typeof schema.transactions.$inferSelect;
const COLUMNS = ['accountId', 'date', 'sequence', 'amountPaise', 'markTargetPaise', 'categoryId', 'payeeId', 'notes', 'transferPartnerId', 'fxRateScaled', 'fxScale', 'deletedAt'] as const satisfies readonly (keyof Row)[];
type Column = (typeof COLUMNS)[number];

interface Changed {
	/** Null for a row the save added. */
	readonly before: Row | null;
	readonly after: Row;
	readonly columns: readonly Column[];
}
interface Kept {
	readonly token: string;
	readonly id: string;
	readonly rows: readonly Changed[];
}
/** The last few of each person's changes, newest last. */
const KEEP = 20;
const kept = new Map<string, Kept[]>();

/** Undo can't be done; the message says why, in plain words. */
export class UndoError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'UndoError';
	}
}

const read = (db: AppDb, id: string): Row | undefined => db.select().from(schema.transactions).where(eq(schema.transactions.id, id)).get();
/** A value update's amount follows from its value and the rows before it, so it isn't compared. */
const differs = (a: Row, b: Row, c: Column) => a[c] !== b[c] && !(c === 'amountPaise' && b.kind === 'valuationMark');

/** Run a save, and what the page needs to offer its Undo: null when no amount changed. `idOf`: the row it was
 *  about (a new value update has its id only once it is saved). */
export async function undoable<T>(
	database: Db,
	userId: string,
	id: string | null,
	save: () => Promise<T>,
	idOf: (saved: T) => string | null = () => id
): Promise<{ readonly saved: T; readonly undo: EditUndo | null }> {
	const { db } = database;
	const was = new Map<string, Row>();
	const note = (rowId: string | null | undefined) => {
		const r = rowId ? read(db, rowId) : undefined;
		if (r) was.set(r.id, r);
		return r;
	};
	note(note(id)?.transferPartnerId);
	const saved = await save();
	const mainId = idOf(saved);
	const main = mainId ? read(db, mainId) : undefined;
	if (!main) return { saved, undo: null };

	const ids = new Set([main.id, ...was.keys(), ...(main.transferPartnerId ? [main.transferPartnerId] : [])]);
	const rows: Changed[] = [];
	for (const rowId of ids) {
		const [before, after] = [was.get(rowId) ?? null, read(db, rowId)!];
		const columns = before ? COLUMNS.filter((c) => differs(before, after, c)) : COLUMNS;
		if (columns.length > 0) rows.push({ before, after, columns });
	}
	const mine = rows.find((r) => r.after.id === main.id);
	const figure = main.kind === 'valuationMark' ? 'markTargetPaise' : 'amountPaise';
	if (!mine?.columns.includes(figure)) return { saved, undo: null };
	// The half of a transfer in the account of someone who left was let go: not theirs to join again.
	for (const r of rows) if (!(await writable(db, userId, r))) return { saved, undo: null };

	const token = randomUUID();
	kept.set(userId, [...(kept.get(userId) ?? []), { token, id: main.id, rows }].slice(-KEEP));
	const aside: readonly Column[] = [figure, 'fxRateScaled', 'fxScale'];
	return {
		saved,
		undo: {
			token,
			kind: main.kind === 'valuationMark' ? 'value' : 'amount',
			was: mine.before?.[figure] ?? null,
			now: main[figure]!,
			only: mine.columns.every((c) => aside.includes(c))
		}
	};
}

const writable = async (db: AppDb, userId: string, r: Changed): Promise<boolean> =>
	(await canWriteOn(db, userId, r.after.accountId, r.after.date)) && (r.before === null || (await canWriteOn(db, userId, r.before.accountId, r.before.date)));

/** Put a change back. Answers with the row it was about, and the earliest date it touched. */
export async function undoEdit(database: Db, actor: { readonly userId: string }, token: string): Promise<{ id: string; accountId: string; from: string }> {
	const { db } = database;
	const mine = kept.get(actor.userId) ?? [];
	const edit = mine.find((k) => k.token === token);
	if (!edit) throw new UndoError('This can no longer be undone');
	for (const r of edit.rows) if (!(await writable(db, actor.userId, r))) throw new AccountNotFoundError();

	const accounts = new Set(edit.rows.flatMap((r) => [r.after.accountId, r.before?.accountId ?? r.after.accountId]));
	const nowIso = new Date().toISOString();
	db.transaction((tx) => {
		const txDb = tx as unknown as AppDb;
		for (const id of accounts) {
			const a = tx.select({ status: schema.accounts.status }).from(schema.accounts).where(eq(schema.accounts.id, id)).get();
			if (a?.status !== 'open') throw new ClosedAccountError('This account is closed. Reopen it to change its rows.');
		}
		for (const { before, after, columns } of edit.rows) {
			const now = read(txDb, after.id);
			if (!now || now.deletedAt !== after.deletedAt || columns.some((c) => differs(now, after, c))) throw new UndoError('It was changed again since');
			if (before === null) {
				tx.update(schema.transactions).set({ deletedAt: nowIso, transferPartnerId: null, updatedAt: nowIso }).where(eq(schema.transactions.id, after.id)).run();
				continue;
			}
			if (gone(txDb, before, columns)) throw new UndoError('Its category or payee was removed since');
			const set: Record<string, unknown> = { updatedAt: nowIso };
			for (const c of columns) set[c] = before[c];
			// Its old place in the day, unless another row has taken it.
			if (columns.includes('sequence') && taken(txDb, before)) set.sequence = nextSequenceOn(txDb, before.accountId, before.date);
			tx.update(schema.transactions).set(set).where(eq(schema.transactions.id, after.id)).run();
		}
		for (const id of accounts) reconcileMarks(txDb, id, nowIso);
	});
	kept.set(actor.userId, mine.filter((k) => k !== edit));
	const main = read(db, edit.id)!;
	return { id: edit.id, accountId: main.accountId, from: edit.rows.flatMap((r) => [r.after.date, r.before?.date ?? r.after.date]).sort()[0]! };
}

const taken = (db: AppDb, r: Row): boolean =>
	db
		.select({ id: schema.transactions.id })
		.from(schema.transactions)
		.where(and(eq(schema.transactions.accountId, r.accountId), eq(schema.transactions.date, r.date), eq(schema.transactions.sequence, r.sequence), ne(schema.transactions.id, r.id)))
		.get() !== undefined;

/** The category or payee to go back to was deleted (or merged into another) meanwhile. */
function gone(db: AppDb, r: Row, columns: readonly Column[]): boolean {
	const live = (table: typeof schema.categories | typeof schema.payees, id: string) =>
		db.select({ id: table.id }).from(table).where(and(eq(table.id, id), isNull(table.deletedAt))).get() !== undefined;
	return (
		(columns.includes('categoryId') && r.categoryId !== null && !live(schema.categories, r.categoryId)) ||
		(columns.includes('payeeId') && r.payeeId !== null && !live(schema.payees, r.payeeId))
	);
}
