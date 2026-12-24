import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import type { ListBase, PagedList } from '$lib/register/pages.svelte';
import Harness from './PagedListHarness.svelte';

// A list in another order than by date needs its older rows through a reload too (B1): sorted with only the
// newest ones, a delete put the wrong rows first until the rest were back.
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});
const rows = (...ids: number[]) => ids.map((n) => ({ id: String(n), date: `2026-01-0${n}` }));
type Row = { id: string; date: string };

describe('PagedList through a reload', () => {
	it('keeps the older rows until they are back, and never one that is gone', async () => {
		const answers: ((page: ListBase<Row>) => void)[] = [];
		vi.stubGlobal('fetch', () => new Promise((ok) => answers.push((page) => ok({ ok: true, json: async () => page }))));
		const settle = async () => {
			for (let i = 0; i < 6; i++) await Promise.resolve();
			flushSync();
		};
		let list!: PagedList<Row>;
		const expose = (l: PagedList<Row>) => (list = l);
		const { container, rerender } = render(Harness, { base: { rows: rows(6, 5, 4), next: '4' }, expose });
		expect(list.settled).toBe(false);
		void list.all();
		answers.shift()!({ rows: rows(3, 2, 1), next: null });
		await settle();
		expect(container.textContent).toBe('654321');
		expect(list.settled).toBe(true);

		// 5 and 2 were deleted: the reload brings its newest rows first.
		await rerender({ base: { rows: rows(6, 4, 3), next: '3' }, expose });
		flushSync();
		expect(list.rows.length).toBe(3);
		expect(list.settled).toBe(true);
		expect(container.textContent).toBe('64321');
		answers.shift()!({ rows: rows(1), next: null });
		await settle();
		expect(container.textContent).toBe('6431');
		expect(list.steady).toBe(list.rows);
	});
});
