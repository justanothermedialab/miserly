/**
 * feed-order.ts: the order of a list over several accounts (D4 RD10): by day, and within a day what was added
 * last first. `sequence` counts within one account's day, so between accounts it says nothing: a row just
 * added stood below the others' five.
 *
 * One account's own order is never contradicted, even where its rows were moved by hand: a row counts as
 * added when it, or any row before it in its account's day, was added last. So a list over one account is
 * its register, and `(date, added, sequence, id)` is a full order that pages can be cut by.
 */

/** When the row aliased `t` counts as added, for raw SQL. */
export const addedSql = (t: string): string =>
  `(SELECT max(o.created_at) FROM transactions o WHERE o.account_id = ${t}.account_id AND o.date = ${t}.date AND o.sequence <= ${t}.sequence)`;

/** Where a page of such a list ends: its last row's place, newest first. */
export interface FeedCursor {
  readonly date: string;
  readonly added: string;
  readonly sequence: number;
  readonly id: string;
}
/** A cursor as the page carries it (`date|added|sequence|id`), and back; null when unreadable. */
export function cursorText(c: FeedCursor): string {
  return `${c.date}|${c.added}|${c.sequence}|${c.id}`;
}
export function parseCursor(text: string | null | undefined): FeedCursor | null {
  const m = /^(\d{4}-\d{2}-\d{2})\|([\dT:.Z -]{1,32})\|(-?\d{1,15})\|([\w-]{1,64})$/u.exec(text ?? '');
  return m ? { date: m[1]!, added: m[2]!, sequence: Number(m[3]), id: m[4]! } : null;
}
