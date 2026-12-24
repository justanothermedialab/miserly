/** words.ts: a report's dates in words, as the phone's headlines say them. The year only when it isn't this one. */
import { monthName } from '$lib/dates';

const yearOf = (iso: string, todayIso: string) => (iso.slice(0, 4) === todayIso.slice(0, 4) ? '' : ` ${iso.slice(0, 4)}`);
const dayOf = (iso: string) => Number(iso.slice(8, 10));

/** "October", "October 2025". */
export const monthWords = (ym: string, todayIso: string): string => `${monthName(ym)}${yearOf(ym, todayIso)}`;
/** "1 May to 14 October", "1 to 14 October", "14 October". */
export function periodWords(from: string, to: string, todayIso: string): string {
	const end = `${dayOf(to)} ${monthWords(to, todayIso)}`;
	if (from === to) return end;
	if (from.slice(0, 7) === to.slice(0, 7)) return `${dayOf(from)} to ${end}`;
	return `${dayOf(from)} ${from.slice(0, 4) === to.slice(0, 4) && to.slice(0, 4) !== todayIso.slice(0, 4) ? monthName(from) : monthWords(from, todayIso)} to ${end}`;
}
/** "in October, to the 14th" while the month runs, "in September" once it is over. */
export function inMonth(ym: string, todayIso: string): string {
	const running = ym === todayIso.slice(0, 7);
	const d = dayOf(todayIso);
	const th = d % 100 > 10 && d % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][d % 10] ?? 'th');
	return `in ${monthWords(ym, todayIso)}${running ? `, to the ${d}${th}` : ''}`;
}
/** "May to September", for the months an average counts. */
export const spanWords = (first: string, last: string, todayIso: string): string =>
	first === last ? monthWords(first, todayIso) : `${first.slice(0, 4) === last.slice(0, 4) ? monthName(first) : monthWords(first, todayIso)} to ${monthWords(last, todayIso)}`;
