/** One or two letters for a person's picture: "Alice" is AL, "Alice Sharma" is AS. */
export function initialsOf(name: string): string {
	const words = name.trim().split(/\s+/);
	return (words.length > 1 ? words.slice(0, 2).map((w) => w[0]).join('') : name.trim().slice(0, 2)).toUpperCase();
}
