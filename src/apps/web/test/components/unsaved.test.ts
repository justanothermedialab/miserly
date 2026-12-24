import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { watchUnsaved, type Unsaved } from '$lib/unsaved';

let u: Unsaved;
const typeIn = (id: string) => document.getElementById(id)!.dispatchEvent(new Event('input', { bubbles: true }));
beforeEach(() => {
	document.body.innerHTML = `
		<form id="save" method="post"><input id="payee" /><input id="box" type="checkbox" /></form>
		<form id="find" method="get"><input id="from" /></form>
		<input id="search" />
		<table><tbody><tr data-txrow="1"><td><input id="cell" /></td></tr></tbody></table>`;
	u = watchUnsaved();
});
afterEach(() => {
	u.stop();
	document.body.innerHTML = '';
});

describe('watchUnsaved', () => {
	it('counts text typed into a form that saves, until it is submitted', () => {
		expect(u.pending()).toBe(false);
		typeIn('payee');
		expect(u.pending()).toBe(true);
		document.getElementById('save')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		expect(u.pending()).toBe(false);
	});
	it('stops counting when the form or the cell closes', () => {
		typeIn('payee');
		document.getElementById('save')!.remove();
		expect(u.pending()).toBe(false);
		typeIn('cell');
		expect(u.pending()).toBe(true);
		document.getElementById('cell')!.remove();
		expect(u.pending()).toBe(false);
	});
	it('ignores searches, filters and checkboxes', () => {
		for (const id of ['search', 'from', 'box']) typeIn(id);
		expect(u.pending()).toBe(false);
	});
});
