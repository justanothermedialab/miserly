/**
 * phone-account.ts: an account closed or reopened from a phone (its Edit account, and the note at the top
 * of a closed one). Posts to the window's own actions (F1 RD15) and says how it went.
 */
import { postAction } from './phone-edit.svelte';
import { phoneNotice } from './phone-notice.svelte';
import { reopenedWords, type Emptied } from './reopen-words';
import { refreshInPlace } from './phone-refresh';

/** Null once it is open again, else why it isn't (its name is taken, the server can't be reached). */
export async function reopenAccount(id: string, money: (paise: number) => string): Promise<string | null> {
	let emptied: Emptied | null;
	try {
		const a = await postAction(`/accounts/${id}?/reopen`, {});
		if (!a.ok) return a.errors._ ?? 'Try again.';
		emptied = (a.data.emptied as Emptied | null | undefined) ?? null;
	} catch {
		return "This phone can't reach Miserly.";
	}
	await refreshInPlace();
	phoneNotice.show(reopenedWords(emptied, money));
	return null;
}
