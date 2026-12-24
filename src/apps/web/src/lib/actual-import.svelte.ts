/**
 * actual-import.svelte.ts: the Actual import as a person goes through it (F4): the file opened, the
 * preview's choices, what stops it, and the run with its progress. ImportCard draws it as the window's
 * dialog, PhoneImport as the phone's pages. The file is sent twice (preview, then import with the
 * choices), so nothing is held on the server.
 */
import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import { historySettled } from './phone-history.svelte';
import { transferCounts } from './import-counts';
import { epsOfOptions, parseEpsOf, sharedEpsOf, unresolvedAddAs } from './import-eps';
import type { DepositsAre, ImportPreview } from './server/import/actual-import';

export interface ImportLogEntry {
	id: string;
	createdAt: string;
	fileName: string;
	accounts: number;
	transactions: number;
	categories: number;
	payees: number;
	canUndo: boolean;
	undo: { refusal: string | null; typedSince: number; halvesKept: number } | null;
}
export type ImportChoice = { include: boolean; addAs: string; name: string; deposits: DepositsAre };

export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
export const nameList = (names: readonly string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
/** The server's name rule (names.ts): one per owner and type, compared trimmed, spaced and lower-cased. */
const norm = (s: string) => s.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();

const UNREACHED = "Miserly can't be reached. Try again once it can.";
/** The action's answer; null when it can't be read, 'unreached' when nothing answered. */
async function post(action: string, body: FormData) {
	let res: Response;
	try {
		res = await fetch(`/settings?/${action}`, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
	} catch {
		return 'unreached' as const;
	}
	try {
		const answer = deserialize(await res.text());
		if (answer.type === 'redirect') await invalidateAll(); // Signed out: the page's own load goes to sign-in.
		return answer;
	} catch {
		return null;
	}
}

export class ActualImport {
	file: File | null = null;
	preview = $state<ImportPreview | null>(null);
	fileName = $state('');
	choices = $state<Record<string, ImportChoice>>({});
	groupKinds = $state<Record<string, 'spending' | 'investments'>>({});
	open = $state(false);
	busy = $state(false);
	error = $state<string | null>(null);
	done = $state<string | null>(null);
	progress = $state<{ done: number; total: number } | null>(null);

	/** The Add account list, with an "EPS of" entry after EPF for each EPF there will be (F4 RD9). */
	allOptions = $derived.by(() => {
		if (!this.preview) return [];
		const eps = epsOfOptions(this.preview, this.choices);
		const at = this.preview.options.findIndex((o) => o.type === 'epf') + 1;
		return at > 0 ? [...this.preview.options.slice(0, at), ...eps, ...this.preview.options.slice(at)] : [...this.preview.options, ...eps];
	});
	options = $derived(new Map(this.allOptions.map((o) => [o.key, o])));
	optionGroups = $derived([...new Set(this.allOptions.map((o) => o.group))].map((g) => ({ group: g, items: this.allOptions.filter((o) => o.group === g) })));

	ticked = $derived((this.preview?.accounts ?? []).filter((a) => this.choices[a.actualId]?.include));
	rowsToAdd = $derived(this.ticked.reduce((s, a) => s + a.rows, 0));
	transfers = $derived(transferCounts(this.preview?.accounts ?? [], new Set(this.ticked.map((a) => a.actualId))));
	payeeCount = $derived(new Set(this.ticked.flatMap((a) => a.payeeIds)).size);
	splitCount = $derived(new Set(this.ticked.flatMap((a) => a.splitIds)).size);
	clashes = $derived(this.ticked.filter((a) => this.clash(a.actualId)).length);
	unresolved = $derived(this.preview ? unresolvedAddAs(this.preview, this.choices) : []);
	sharedEps = $derived(this.preview ? sharedEpsOf(this.preview, this.choices).length : 0);
	blocked = $derived(this.clashes > 0 || this.unresolved.length > 0 || this.sharedEps > 0 || this.rowsToAdd + this.ticked.filter((a) => !a.existing).length === 0);
	/** Why Import is greyed, said beside it (U5): a greyed button with no reason reads as broken. */
	blockedReason = $derived(
		this.clashes > 0
			? `Rename the ${this.clashes === 1 ? 'account' : `${this.clashes} accounts`} marked in red to import`
			: this.unresolved.length > 0
				? `Choose what ${this.unresolved.length === 1 ? '1 account is' : `${this.unresolved.length} accounts are`} added as`
				: this.sharedEps > 0
					? 'Each EPS takes one account from Actual'
					: this.blocked
						? (this.preview?.accounts ?? []).every((a) => a.existing && a.rows === 0)
							? 'Everything in this file is already in Miserly'
							: 'Tick an account with rows to import'
						: null
	);

	clash(id: string): boolean {
		const accounts = this.preview?.accounts ?? [];
		const a = accounts.find((x) => x.actualId === id);
		const c = this.choices[id];
		if (!a || !c || !c.include || a.existing || parseEpsOf(c.addAs)) return false;
		const type = this.options.get(c.addAs)?.type ?? '';
		const name = norm(c.name);
		if (name === '' || (this.preview?.takenNames[type] ?? []).includes(name)) return true;
		return accounts.some((b) => {
			const o = this.choices[b.actualId];
			return b.actualId !== id && !b.existing && !!o?.include && this.options.get(o.addAs)?.type === type && norm(o.name) === name;
		});
	}

	/** What to say beside a name that clashes: another account here has it, or another in this file. */
	clashReason(id: string): string {
		const c = this.choices[id];
		const option = this.options.get(c?.addAs ?? '');
		if (!c || c.name.trim() === '') return 'Give the account a name';
		const here = (this.preview?.takenNames[option?.type ?? ''] ?? []).includes(norm(c.name));
		return here ? `You have an open ${option?.label ?? 'account'} by this name. Rename it here.` : `Another ${option?.label ?? 'account'} in this file has this name. Rename one of them.`;
	}

	async openFile(f: File): Promise<void> {
		this.error = this.done = null;
		this.busy = true;
		const body = new FormData();
		body.set('file', f);
		const result = await post('importPreview', body);
		this.busy = false;
		if (result === 'unreached') this.error = UNREACHED;
		else if (result?.type === 'success' && result.data?.importPreview) {
			this.file = f;
			const p = (this.preview = result.data.importPreview as ImportPreview);
			this.fileName = String(result.data.importFileName ?? f.name);
			const opts = new Map(p.options.map((o) => [o.key, o]));
			const moneyIn = (key: string) => (parseEpsOf(key) ? p.epsOption : opts.get(key))?.depositsMoneyIn;
			this.choices = Object.fromEntries(
				p.accounts.map((a) => [a.actualId, { include: !a.startsAfterToday, addAs: a.addAs, name: a.existing?.name ?? a.name, deposits: moneyIn(a.addAs) ? 'moneyIn' : 'return' }])
			);
			this.groupKinds = Object.fromEntries(p.transferGroups.map((g) => [g.actualId, g.defaultKind]));
			this.open = true;
		} else if (result?.type === 'failure') this.error = String(result.data?.importError ?? 'This file could not be read.');
		else this.error = 'This file could not be read.';
	}

	/** Reads how far it has got every half second while it runs (it runs in slices, so the server
	 *  answers meanwhile). True once it is in; `done` then says what came. */
	async run(): Promise<boolean> {
		if (!this.file || this.blocked) return false;
		this.busy = true;
		this.error = null;
		this.progress = null;
		const body = new FormData();
		body.set('file', this.file);
		body.set('choices', JSON.stringify({ accounts: this.choices, groupKinds: this.groupKinds }));
		const poll = setInterval(async () => {
			try {
				const res = await fetch('/settings/import-progress');
				const p = res.ok ? ((await res.json()) as { done: number; total: number } | null) : null;
				if (this.busy && p) this.progress = p;
			} catch {
				// The bar keeps its last figure; the import's own answer still comes.
			}
		}, 500);
		const result = await post('importRun', body);
		clearInterval(poll);
		this.busy = false;
		this.progress = null;
		if (result === 'unreached') {
			this.error = UNREACHED;
			return false;
		}
		if (result?.type === 'success' && result.data?.imported) {
			const r = result.data.imported as { accounts: number; transactions: number };
			this.open = false;
			this.preview = null;
			this.file = null;
			await historySettled(); // On a phone the sheet gives its place back first.
			await invalidateAll();
			this.done = `Imported ${plural(r.transactions, 'transaction')}${r.accounts > 0 ? ` into ${plural(r.accounts, 'new account')}` : ''}.`;
			return true;
		}
		this.error = result?.type === 'failure' ? String(result.data?.importError ?? 'The import did not run.') : 'The import did not run.';
		return false;
	}

	addAs(id: string, key: string): void {
		const c = this.choices[id];
		if (!c) return;
		c.addAs = key;
		c.deposits = this.options.get(key)?.depositsMoneyIn ? 'moneyIn' : 'return';
	}
}

export const depositLabel = (d: DepositsAre): string => (d === 'moneyIn' ? 'Money put in' : 'Return');
