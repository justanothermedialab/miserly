/**
 * unsaved.ts: is there typed text on the page that a reload or Back would lose?
 *
 * Text typed into a form that saves (Quick add, Add account, a register's entry row, a dialog) or
 * into a cell being edited counts until its form is submitted or it leaves the page (saved or
 * cancelled). Searches and filters don't: they save nothing. Only what a person types sets it (the
 * browser's `input` event), so a form filled with its defaults never does.
 */
export interface Unsaved {
	/** Typed text would be lost now. */
	pending(): boolean;
	stop(): void;
}

const TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), textarea';

export function watchUnsaved(doc: Document = document): Unsaved {
	let typed: Element | null = null;
	const oninput = (e: Event) => {
		const el = e.target;
		if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !el.matches(TEXT)) return;
		if (el.form?.method === 'post') typed = el.form;
		else if (!el.form && el.closest('tr[data-txrow]')) typed = el;
	};
	const onsubmit = (e: Event) => {
		if (e.target === typed) typed = null;
	};
	doc.addEventListener('input', oninput, true);
	doc.addEventListener('submit', onsubmit, true);
	return {
		pending: () => typed?.isConnected ?? false,
		stop() {
			doc.removeEventListener('input', oninput, true);
			doc.removeEventListener('submit', onsubmit, true);
		}
	};
}
