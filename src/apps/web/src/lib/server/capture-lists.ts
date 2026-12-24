/**
 * capture-lists.ts: what the phone's Add shows beside the names it already has: the payees paid most
 * recently, and what each open account holds (the viewer's part, in the currency for totals). Read
 * when Add opens, from the same viewer-scoped feeds as the Dashboard (P0).
 */
import { Money, formatDate, toBase, today } from '@miserly/core';
import { appClock } from './clock';
import type { Db } from './db/client';
import { accountSummary, activityPage } from './dashboard';
import { loadRateTable } from './rates';

export interface CaptureLists {
  /** Payees of the latest payments, newest first. */
  readonly recent: string[];
  /** Account id to its balance today; an account with no rate for its currency is left out. */
  readonly balances: Record<string, number>;
  /** The accounts of the latest rows, for Search before anything is typed. */
  readonly lately: string[];
}

export async function captureLists(database: Db, userId: string): Promise<CaptureLists> {
  const [page, groups] = await Promise.all([activityPage(database, userId, { limit: 100 }), accountSummary(database, userId)]);
  const rates = loadRateTable(database.db);
  const now = formatDate(today(appClock())); // A payment still to come isn't a recent one.
  const paid = page.rows.flatMap((r) => (r.date <= now && r.entryType === 'ordinary' && r.amountPaise < 0 && r.payeeName ? [r.payeeName] : []));
  const balances: Record<string, number> = {};
  for (const a of groups.flatMap((g) => g.accounts)) {
    const base = toBase(Money.fromPaise(a.sharePaise, a.currency), rates);
    if (base) balances[a.id] = base.paise;
  }
  return { recent: [...new Set(paid)].slice(0, 7), balances, lately: [...new Set(page.rows.filter((r) => r.date <= now).map((r) => r.accountId))].slice(0, 4) };
}
