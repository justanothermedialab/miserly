/**
 * capture-lists.test.ts: what the phone's Add shows beside names: the latest payees, and each open
 * account's balance at the viewer's part in the currency for totals. Never another person's (P0).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createDb, type Db } from '../src/lib/server/db/client';
import { allStatements } from '../src/lib/server/db/migrate';
import * as schema from '../src/lib/server/db/schema';
import { captureLists } from '../src/lib/server/capture-lists';
import { createAccount } from '../src/lib/server/accounts';
import { createTransaction } from '../src/lib/server/transactions';

let h: Db;
afterEach(() => h.sqlite.close());

async function seed() {
	h = createDb(':memory:');
	for (const stmt of allStatements()) h.sqlite.exec(stmt);
	h.db.insert(schema.users).values(['alice', 'bob'].map((id) => ({ id, username: id, displayName: id, role: 'member' as const }))).run();
	const acct = async (ownerId: string, name: string, currency = 'INR') =>
		(await createAccount(h, { ownerId, type: 'bank', name, currency, openingPaise: 1_000_00, openingDate: '2024-01-01' })).id;
	return { own: await acct('alice', 'Own'), usd: await acct('alice', 'Dollars', 'USD'), joint: await acct('alice', 'Joint'), bobs: await acct('bob', 'Private') };
}
const pay = (userId: string, accountId: string, payeeName: string, date: string, amountPaise = -100_00) =>
	createTransaction(h, { userId }, { accountId, date, amountPaise, payeeName, categoryId: null, notes: null });

describe('captureLists', () => {
	it('lists the latest payees once each, newest first, payments only', async () => {
		const a = await seed();
		await pay('alice', a.own, 'Zepto', '2024-02-01');
		await pay('alice', a.own, 'Ola', '2024-02-02');
		await pay('alice', a.own, 'Zepto', '2024-02-03');
		await pay('alice', a.own, 'Employer', '2024-02-04', 5_000_00);
		await pay('alice', a.own, 'Next year’s rent', '2999-01-01');
		expect((await captureLists(h, 'alice')).recent).toEqual(['Zepto', 'Ola']);
	});

	it('gives balances at the viewer’s part, and none for a currency with no rate', async () => {
		const a = await seed();
		h.db.insert(schema.accountMembers).values({ accountId: a.joint, userId: 'bob' }).run();
		expect((await captureLists(h, 'alice')).balances).toEqual({ [a.own]: 1_000_00, [a.joint]: 500_00 });
		h.db.insert(schema.rates).values({ id: 'r', currency: 'USD', baseCurrency: 'INR', rateScaled: 80_000_000, scale: 6, asOf: '2024-01-01' }).run();
		expect((await captureLists(h, 'alice')).balances[a.usd]).toBe(80_000_00);
	});

	it('shows nothing of an account the viewer doesn’t hold', async () => {
		const a = await seed();
		await pay('alice', a.own, 'Secret Clinic', '2024-02-01');
		const bob = await captureLists(h, 'bob');
		expect(bob).toEqual({ recent: [], balances: { [a.bobs]: 1_000_00 }, lately: [] });
		expect((await captureLists(h, 'alice')).lately).toEqual([a.own]);
	});
});
