/**
 * phone-focus.ts: the cursor goes to a form's first box once its sheet is up. On a phone that hangs for a
 * moment that comes late, and the person may be typing in another box by then: it stays where they put it.
 */
export function focusFirst(first: () => HTMLInputElement | null | undefined): void {
	setTimeout(() => {
		const input = first();
		const now = document.activeElement;
		const typing = now !== input && now instanceof HTMLInputElement && input?.closest('[data-phone-sheet]')?.contains(now);
		if (!typing) input?.focus();
	}, 60);
}
