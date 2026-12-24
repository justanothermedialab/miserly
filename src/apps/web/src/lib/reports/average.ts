/**
 * The monthly average leaves out a month still running (R2 RD14): half of October in it made every
 * month look cheaper than it was. A range of finished months averages all of them.
 */

/** How many of `months` ('YYYY-MM', in order) the average counts: all of them, less a last one that `todayIso` is inside. */
export function averagedMonths(months: readonly string[], todayIso: string): number {
	if (months.length < 2 || months.at(-1) !== todayIso.slice(0, 7)) return months.length;
	const [y, m] = todayIso.split('-').map(Number) as [number, number];
	const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
	return Number(todayIso.slice(8, 10)) === lastDay ? months.length : months.length - 1;
}

/** The average of the first `counted` months' figures, in whole paise. */
export function monthlyAverage(byMonth: readonly number[], counted: number): number {
	if (counted <= 0) return 0;
	return Math.round(byMonth.slice(0, counted).reduce((s, v) => s + v, 0) / counted);
}
