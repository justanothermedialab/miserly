/**
 * keypad.ts: a figure being typed on the phone's own keypad. It is kept as the text typed ("450.",
 * "450.5"), so the screen shows each key as it lands, and read as whole paise, never as a float.
 */
import type { BoundMoney } from './format-context';

/** ₹99,99,99,99,999: past it a key does nothing (a slipped finger, not an amount). */
const MAX_WHOLE = 11;

/** The text after a key: a digit, "00", "." or "del". */
export function pressKey(text: string, key: string, decimals = 2): string {
	if (key === 'del') return text.slice(0, -1);
	if (key === '.') return text.includes('.') ? text : `${text || '0'}.`;
	const [whole = '', part] = text.split('.');
	if (part !== undefined) return text + key.slice(0, Math.max(0, decimals - part.length));
	const next = (whole + key).replace(/^0+(?=\d)/u, '');
	return next.length > MAX_WHOLE ? text : next;
}

/** The typed figure in paise. */
export function paiseOf(text: string): number {
	const [whole = '', part = ''] = text.split('.');
	return Number(whole || 0) * 100 + Number(part.slice(0, 2).padEnd(2, '0'));
}

/** Paise as the plain text a form posts: "450.50". */
export const plainAmount = (paise: number): string => `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;

/** The typed figure as the app writes money, with only the decimals typed so far: "₹1,234.5". */
export function typedMoney(m: BoundMoney, text: string, currency: string): string {
	const [whole = '', part] = text.split('.');
	return m.money(Number(whole || 0) * 100, { currency }).replace(/\.00$/u, '') + (part === undefined ? '' : `.${part}`);
}

/**
 * The other account's amount in a transfer across currencies, from a typed rate: `per` says which side
 * the rate is quoted in ("₹83.60 for $1" on a rupee account is `here`). Null until both are typed.
 */
export function otherAmount(herePaise: number, rate: string, per: 'here' | 'there'): number | null {
	const r = Number(rate);
	if (!(herePaise > 0) || !(r > 0)) return null;
	const there = Math.round(per === 'here' ? herePaise / r : herePaise * r);
	return Number.isSafeInteger(there) && there > 0 ? there : null;
}

/** The rate two typed amounts make, as it is quoted: 2 decimals, more under 1. */
export function rateText(herePaise: number, therePaise: number, per: 'here' | 'there'): string {
	const r = per === 'here' ? herePaise / therePaise : therePaise / herePaise;
	return r.toFixed(r >= 1 ? 2 : 6);
}
