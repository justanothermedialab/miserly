/**
 * row-name.ts: what a transaction with no payee is called. One that closing an account made has none, and read
 * "No payee, Balance adjustment"; it is money written off. An import's own adjustments carry a note.
 */
/** The seeded category a close uses (server/seed.ts makes it). */
export const BALANCE_ADJUSTMENT_CATEGORY_ID = 'sys-balance-adjustment';

export const noPayeeName = (r: { readonly categoryId: string | null; readonly amountPaise: number; readonly notes: string | null }): string =>
	r.categoryId !== BALANCE_ADJUSTMENT_CATEGORY_ID ? 'No payee' : r.amountPaise < 0 && !r.notes ? 'Written off' : 'Adjustment';
