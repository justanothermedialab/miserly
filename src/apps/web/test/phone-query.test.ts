import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { PHONE_QUERY, phoneBack, phonePlace, phoneTitle } from '../src/lib/phone';
import { trailFor } from '../src/lib/page-title';
import { initialsOf } from '../src/lib/initials';

describe('the phone layout', () => {
	it('switches at the same place in code and in CSS', () => {
		const css = fs.readFileSync(new URL('../src/app.css', import.meta.url), 'utf8');
		expect(css.match(/@custom-variant phone \{\s*@media ([^{]+?)\s*\{/u)?.[1]).toBe(PHONE_QUERY);
	});
	it('puts every page under one of the four places, or in the menu', () => {
		expect(['/', '/accounts', '/accounts/x1', '/sections/fd', '/transactions', '/inbox', '/reports'].map(phonePlace)).toEqual(['home', 'accounts', 'accounts', 'accounts', 'transactions', 'transactions', 'reports']);
		expect(['/settings', '/categories', '/payees'].map(phonePlace)).toEqual([null, null, null]);
	});
	it('has a way back from every page but the four', () => {
		const back = (p: string, crumb?: string, section?: { label: string; href: string }) => phoneBack(p, trailFor(p, crumb, section).parent)?.href ?? null;
		expect(['/', '/accounts', '/transactions', '/reports'].map((p) => back(p))).toEqual([null, null, null, null]);
		expect(back('/inbox')).toBe('/transactions');
		expect(back('/settings')).toBe('/');
		expect(back('/sections/fd')).toBe('/accounts');
		expect(back('/accounts/x1', 'SBI FD', { label: 'Fixed deposits', href: '/sections/fd' })).toBe('/accounts');
	});
	it('goes back from what the menu opens to the page it was opened over', () => {
		const from = { label: 'Transactions', href: '/transactions?q=zepto' };
		expect([phoneBack('/settings', null, from), phoneBack('/settings', null)?.href]).toEqual([from, '/']);
		expect(phoneBack('/accounts', null, from)).toBeNull();
		expect(phoneBack('/settings/members', { label: 'Settings', href: '/settings' }, from)?.href).toBe('/settings');
	});
	it('names pages and people as the bar does', () => {
		expect([phoneTitle('All accounts'), phoneTitle('HDFC Salary')]).toEqual(['Accounts', 'HDFC Salary']);
		expect([initialsOf('Alice'), initialsOf('Alice Sharma Rao')]).toEqual(['AL', 'AS']);
	});
});
