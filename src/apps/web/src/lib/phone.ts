import type { BoundMoney } from './format-context';

/**
 * The phone layout's one condition, for code; app.css has the same one as the `phone:` variant.
 * Under 600 px wide, or a phone turned sideways (short, and touched by a finger: the desktop
 * window is never under 600 px tall). Change both together (test/phone-query.test.ts).
 */
export const PHONE_QUERY = '(width < 600px), (height < 500px) and (pointer: coarse)';

/** A page's name in the phone's bar, where it isn't the window's: the bar at the bottom says the same. */
const SHORT: Record<string, string> = { 'All accounts': 'Accounts', 'All transactions': 'Transactions' };
export const phoneTitle = (name: string): string => SHORT[name] ?? name;

export type PhonePlace = 'home' | 'accounts' | 'transactions' | 'reports';

/** Which of the four places a page belongs to; null for what sits in the menu. */
export function phonePlace(pathname: string): PhonePlace | null {
	const first = pathname.split('/')[1] ?? '';
	if (first === '') return 'home';
	if (first === 'accounts' || first === 'sections') return 'accounts';
	if (first === 'transactions' || first === 'inbox') return 'transactions';
	return first === 'reports' ? 'reports' : null;
}

export interface BackTo {
	label: string;
	href: string;
}

/**
 * Where Back goes from a page that isn't one of the four; null on the four themselves. What the menu
 * opens (Settings, Categories, Payees) goes back to `from`, the last page of the four it was opened over.
 */
export function phoneBack(pathname: string, parent: BackTo | null, from: BackTo | null = null): BackTo | null {
	// An account's Back is Accounts, where a phone lists them all; the window's path has the section between.
	if (parent && pathname.startsWith('/accounts/')) return { label: 'Accounts', href: '/accounts' };
	if (parent) return { ...parent, label: phoneTitle(parent.label) };
	if (pathname === '/inbox') return { label: 'Transactions', href: '/transactions' };
	const segs = pathname.split('/').filter(Boolean);
	return segs.length === 1 && phonePlace(pathname) !== null || segs.length === 0 ? null : (from ?? { label: 'Dashboard', href: '/' });
}

/** An amount as it is said aloud: a screen reader skips "−", so "−₹450.00" is "₹450.00 out". */
export function spokenAmount(text: string): string {
	const sign = text[0];
	return sign === '−' ? `${text.slice(1)} out` : sign === '+' ? `${text.slice(1)} in` : text;
}
/** A balance said aloud: below zero is "minus". */
export const spokenBalance = (text: string): string => `balance ${text.replace('−', 'minus ')}`;

/** An amount in whole rupees (the set's rule: paise where transactions are, whole rupees in totals). */
export const wholeMoney = (m: BoundMoney, paise: number, currency?: string): string =>
	m.money(Math.sign(paise) * Math.round(Math.abs(paise) / 100) * 100, { currency }).replace(/\.00$/u, '');
/** A change in whole rupees, with its sign. */
export const signedWhole = (m: BoundMoney, paise: number, currency?: string): string =>
	m.signedMoney(Math.sign(paise) * Math.round(Math.abs(paise) / 100) * 100, { currency }).replace(/\.00$/u, '');
