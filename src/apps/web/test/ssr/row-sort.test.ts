/**
 * row-sort.test.ts: a column's sort waits for the rows still loading (B1): sorted without them, All
 * transactions showed the wrong rows first for as long as they took.
 */
import { describe, expect, it } from 'vitest';
import { RowSort, type GridRow } from '../../src/lib/register/grid.svelte';

const row = (id: string, amountPaise: number, payeeName: string): GridRow => ({ id, date: `2026-01-0${id}`, amountPaise, payeeName, categoryId: null, categoryName: null, notes: null, updatedAt: '' });
const all = [row('3', -100, 'Zepto'), row('2', -200, 'Amazon'), row('1', -900, 'Metro')];
const loaded = all.slice(0, 2);
const text = (r: GridRow) => r.payeeName ?? '';
const ids = (rows: GridRow[]) => rows.map((r) => r.id).join('');

describe('RowSort while rows load', () => {
	it('keeps the order on screen until they are all here, then sorts', () => {
		const sort = new RowSort();
		sort.keep(true);
		sort.by('outflow');
		expect(sort.aria('outflow')).toBe('descending'); // The heading answers the click at once.
		sort.keep(false);
		expect(ids(sort.apply(loaded, text, false))).toBe('32');
		expect(ids(sort.apply(all, text, true))).toBe('123');
	});
	it('goes from one sort to the next the same way', () => {
		const sort = new RowSort();
		sort.by('payee');
		sort.keep(true);
		sort.by('outflow');
		sort.keep(false);
		expect(ids(sort.apply(loaded, text, false))).toBe('23');
		sort.by('date');
		sort.by('date');
		expect(sort.plain).toBe(false);
		expect(ids(sort.apply(all, text))).toBe('123');
	});
});
