/** How well a name fits what was typed (lower case): the name itself, its start, a word's start, else 3. */
export function matchRank(label: string, q: string): number {
	const l = label.toLowerCase();
	if (l === q) return 0;
	if (l.startsWith(q)) return 1;
	if (l.split(/[\s&/(-]+/u).some((w) => w.startsWith(q))) return 2;
	return 3;
}

/** The items that fit, best first; ties keep their order. */
export function bestMatches<T>(items: readonly T[], label: (t: T) => string, typed: string): T[] {
	const q = typed.trim().toLowerCase();
	return items
		.map((t) => ({ t, r: matchRank(label(t), q), has: label(t).toLowerCase().includes(q) }))
		.filter((x) => x.r < 3 || x.has)
		.sort((a, b) => a.r - b.r)
		.map((x) => x.t);
}
