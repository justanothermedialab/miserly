/**
 * search-items.ts: the pages and actions a search jumps to, the same in the title bar's search
 * (SearchBox) and on the phone's Search page.
 */
import { ArrowLeftRight, KeyRound, LogOut, Monitor, Moon, Plus, Sun } from '@lucide/svelte';
import { openAddAccount } from '$lib/add-account';
import { applyTheme, type Theme } from '$lib/theme';

export interface SearchItem {
	readonly id: string;
	readonly group: string;
	readonly label: string;
	/** Other words that find it. */
	readonly words: string;
	readonly href?: string;
	readonly run?: () => void;
	/** A colour icon key (pages, accounts) or a menu glyph (commands); the shortcut, if any. */
	readonly icon?: string;
	readonly glyph?: typeof Plus;
	readonly keys?: string;
}

const fire = (name: string) => () => window.dispatchEvent(new CustomEvent(name));

export const COMMANDS: readonly SearchItem[] = [
	{ id: 'c-add', group: 'Actions', label: 'Add transaction', words: 'add transaction new expense income', run: fire('miserly:quickadd'), glyph: Plus, keys: 'Ctrl+Shift+N' },
	{ id: 'c-transfer', group: 'Actions', label: 'New transfer', words: 'new transfer move money', run: fire('miserly:transfer'), glyph: ArrowLeftRight },
	{ id: 'c-account', group: 'Actions', label: 'Add account', words: 'add account new', run: () => openAddAccount(), glyph: Plus },
	{ id: 'c-inbox', group: 'Actions', label: 'To categorize', words: 'categorize inbox uncategorized', href: '/inbox', icon: 'inbox' }
];
export const PAGES: readonly SearchItem[] = (
	[
		['/', 'Dashboard', 'home net worth', 'home'],
		['/transactions', 'All transactions', 'register ledger', 'transactions'],
		['/reports', 'Reports', 'charts spending income', 'reports'],
		['/accounts', 'All accounts', 'sections instruments manage', 'accounts'],
		['/categories', 'Categories', 'groups manage', 'categories'],
		['/payees', 'Payees', 'merchants merge manage', 'payees'],
		['/settings', 'Settings', 'preferences members rates accent', 'settings'],
		['/change-password', 'Change password', 'security', '']
	] as [string, string, string, string][]
).map(([href, label, words, icon]) => ({ id: `p-${href}`, group: 'Go to', label, words, href, ...(icon ? { icon } : { glyph: KeyRound }) }));
/** Themes, then Sign out (which needs the page's own form). */
export const moreItems = (signOut: () => void): SearchItem[] => [
	...(['light', 'dark', 'black', 'system'] as Theme[]).map((t) => ({
		id: `t-${t}`, group: 'Theme', label: `Theme: ${t.charAt(0).toUpperCase()}${t.slice(1)}`, words: `theme mode appearance ${t}`, run: () => applyTheme(t),
		glyph: t === 'light' ? Sun : t === 'system' ? Monitor : Moon
	})),
	{ id: 'c-signout', group: 'Account', label: 'Sign out', words: 'sign out log out logout', run: signOut, glyph: LogOut }
];
export const itemMatches = (i: SearchItem, q: string): boolean => `${i.label} ${i.words}`.toLowerCase().includes(q);
