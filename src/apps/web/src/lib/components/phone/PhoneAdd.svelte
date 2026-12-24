<!--
	PhoneAdd.svelte: a transaction's form on a phone, to add one or change one (the set: the same form).
	The amount is typed on our own keys, then payee, category, account and date are pages inside the sheet.
	Adding posts what Quick add posts (`/capture?/addTransaction`), so a row added here is the same row
	(C2). Changing (`request.row`) posts only what changed, saved together or not at all
	(`/transactions?/saveTx`); what a row doesn't let change is grey (phone-edit.ts). QuickAdd.svelte loads
	it in place of the window's dialog.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { ArrowLeftRight, ChevronRight, CircleAlert, Copy, Info, Trash2 } from '@lucide/svelte';
	import { deserialize } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { dropDraft, keepDraft, readDraft, type AddDraft } from '$lib/add-draft';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import { formatDate } from '$lib/dates';
	import { followOtherResult } from '$lib/forms';
	import { useMoney } from '$lib/format-context';
	import { otherAmount, paiseOf, plainAmount, pressKey, rateText, typedMoney } from '$lib/keypad';
	import { isHolding, isLiability, lastAccount, readLast, rememberAccount } from '$lib/last-account';
	import { bestMatches } from '$lib/match';
	import { MODULE_PROFILES, sectionLabel } from '$lib/modules';
	import { formatShare } from '$lib/format';
	import { spokenAmount, wholeMoney } from '$lib/phone';
	import { editRules, type EditRow, type RowChange } from '$lib/phone-edit';
	import { GONE, actOnRow, postAction, readRow } from '$lib/phone-edit.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { startAfter, startNote } from '$lib/start-date';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import { undoWords, type EditUndo } from '$lib/undo-words';
	import { TRANSFER_PREFIX, pairTakesCategory, rememberedTransferCategory } from '$lib/transfer-targets';
	import type { CaptureLists } from '$lib/server/capture-lists';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneKeypad from './PhoneKeypad.svelte';
	import PhonePick, { type PickGroup, type PickItem } from './PhonePick.svelte';
	import PhoneSay from './PhoneSay.svelte';
	import PhoneSheet from './PhoneSheet.svelte';
	import PhoneToast from './PhoneToast.svelte';
	import PhoneTop from './PhoneTop.svelte';

	interface Account { id: string; name: string; label: string; listLabel?: string; type: string; currency: string; shared?: boolean; openingDate?: string | null }
	interface Group { id: string; name: string; kind: string; categories: { id: string; name: string }[] }
	interface Payee { id: string; displayName: string; nameNormalized: string; rememberedCategoryId: string | null }
	let {
		accounts,
		categoryGroups,
		payees,
		transferCategories,
		request,
		carried = null
	}: {
		accounts: Account[];
		categoryGroups: Group[];
		payees: Payee[];
		transferCategories: Record<string, string>;
		/** Each tap on Add, or on a row (`row`), is a fresh object. */
		request: { kind: string; seq: number; row?: EditRow } | null;
		/** What was in the window's Add when the window became this narrow. */
		carried?: AddDraft | null;
	} = $props();
	const m = useMoney();
	const base = $derived(page.data.baseCurrency as string);

	let open = $state(false);
	let view = $state<'form' | 'payee' | 'transfer' | 'category' | 'account' | 'date'>('form');
	let asking = $state(false);
	let sheet = $state<HTMLElement | null>(null);

	// ── what is typed ────────────────────────────────────────────────────────────
	let amount = $state('');
	let out = $state(true);
	/** −/+ set by hand; until then an income category makes it money in. */
	let ownSign = false;
	let accountId = $state('');
	let payee = $state('');
	let toId = $state(''); // the other account, when it is a transfer
	let category = $state('');
	let ownCategory = false; // picked by hand: another payee doesn't change it
	let date = $state('');
	let notes = $state('');
	let received = $state('');
	let rate = $state('');
	let byRate = $state(false);
	/** The figure the keys type into; null while the notes have the phone's keyboard. */
	let typing = $state<'amount' | 'received' | 'rate' | null>('amount');

	// ── changing a row: as it was when it was opened, and what about it can change ──
	let edit = $state.raw<EditRow | null>(null);
	const can = $derived(edit ? editRules(edit) : null);
	const was = $derived(edit?.transfer ?? null);
	/** The amount as it was: the first digit starts a new figure, as over a selected one. */
	let untyped = $state(false);

	const amountPaise = $derived(paiseOf(amount));
	const self = $derived(
		accounts.find((a) => a.id === accountId) ??
			// A closed account, or one no longer shared, isn't in the lists.
			(edit?.account.id === accountId ? { id: accountId, name: edit.account.name, label: edit.account.name, type: '', currency: edit.account.currency, shared: false } : undefined)
	);
	const other = $derived(toId === '' ? undefined : accounts.find((a) => a.id === toId && a.id !== accountId));
	const fx = $derived(!edit && other && self && other.currency !== self.currency ? other : undefined);
	/** The payee or the other account was changed. */
	const repaired = $derived(edit !== null && (toId !== (was?.accountId ?? '') || (toId === '' && payee !== (edit.payeeName ?? ''))));
	/** Still the transfer it was, whether or not its other side is in the lists. */
	const pair = $derived(was !== null && !repaired ? was : null);
	const isTransfer = $derived(!!other || pair !== null);
	const takesCategory = $derived(edit && !repaired && accountId === edit.account.id ? (pair ? edit.takesCategory : true) : !other || (!!self && pairTakesCategory(self.type, other.type)));
	const kind = $derived(isTransfer ? 'Transfer' : isLiability(self?.type) || (edit?.account.id === accountId && edit.account.liability) ? (out ? 'Charge' : 'Payment') : out ? 'Withdrawal' : 'Deposit');
	// "₹83.60 for $1": in the currency for totals when one side is in it.
	const per = $derived<'here' | 'there'>(self?.currency === base || fx?.currency !== base ? 'here' : 'there');
	const perCcy = $derived((per === 'here' ? self?.currency : fx?.currency) ?? base);
	const oneCcy = $derived((per === 'here' ? fx?.currency : self?.currency) ?? base);
	const otherPaise = $derived(byRate ? (otherAmount(amountPaise, rate, per) ?? 0) : paiseOf(received));
	/** A category hidden since is still the row's own. */
	const catName = $derived(categoryGroups.flatMap((g) => g.categories).find((c) => c.id === category)?.name ?? (category !== '' && category === edit?.categoryId ? (edit.categoryName ?? undefined) : undefined));
	const otherName = $derived(pair && !other ? (pair.state === 'closed' ? pair.name : `${out ? 'To' : 'From'} ${pair.name}`) : (other?.label ?? ''));
	const who = $derived(edit ? (isTransfer ? `a transfer ${out ? 'to' : 'from'} ${other?.label ?? pair!.name}` : payee || 'No payee') : other ? `a transfer ${out ? 'to' : 'from'} ${other.label}` : payee);
	const shownAmount = $derived(`${out ? '−' : '+'}${typing === null ? m.money(amountPaise, { currency: self?.currency ?? base }) : typedMoney(m, amount, self?.currency ?? base)}`);
	const signed = $derived(out ? -amountPaise : amountPaise);
	/** What to save of a row being changed: only what isn't as it was. */
	const changes = $derived.by((): RowChange => {
		if (!edit) return {};
		const c: { -readonly [K in keyof RowChange]: RowChange[K] } = {};
		if (accountId !== edit.account.id) c.accountId = accountId;
		if (repaired) {
			if (toId !== '') c.otherId = toId;
			else c.payee = payee;
		}
		// With another account or payee the category is said outright, so what shows is what is saved.
		if (category !== (edit.categoryId ?? '') || ((repaired || c.accountId) && takesCategory)) c.categoryId = takesCategory ? category || null : null;
		if (signed !== edit.amountPaise) c.amountPaise = signed;
		if (date !== edit.date) c.date = date;
		if (notes.trim() !== edit.notes.trim()) c.notes = notes;
		return c;
	});
	const dirty = $derived(edit ? Object.keys(changes).length > 0 : amountPaise > 0 || payee !== '' || toId !== '' || ownCategory || notes.trim() !== '' || received !== '' || rate !== '');

	// Dated before the account's start: said under Date, with a switch that moves the start (F1 RD26).
	const early = $derived(edit ? null : startNote(date, startAfter(date, [accounts.find((a) => a.id === accountId), other])));
	let moveStart = $state(false);

	const today = () => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	function blank() {
		amount = payee = toId = category = notes = received = rate = '';
		out = true;
		byRate = ownCategory = ownSign = false;
		errors = {};
		problem = null;
		view = 'form';
		typing = 'amount';
		kept = moveStart = false;
		edit = null;
		untyped = false;
	}
	/** The form as a row is now. */
	function take(r: EditRow) {
		edit = r;
		[amount, out, untyped] = [plainAmount(Math.abs(r.amountPaise)), r.amountPaise < 0, true];
		[accountId, payee, toId] = [r.account.id, r.payeeName ?? '', r.transfer?.accountId ?? ''];
		[category, date, notes] = [r.categoryId ?? '', r.date, r.notes];
		ownCategory = category !== '';
	}

	// ── kept until it is saved or thrown away: Android may close the page behind another app ──
	const userId = $derived((page.data.user as { id: string } | null)?.id ?? '');
	/** What shows was typed before and never saved. */
	let kept = $state(false);
	$effect(() => {
		if (!open || edit) return; // A change isn't a new expense to offer at the next Add.
		if (dirty) keepDraft(userId, { amount, out, accountId, payee, toId, category, ownCategory, date, notes, received, rate, byRate });
		else dropDraft(userId);
	});
	function takeUp(from: AddDraft | null) {
		const d = from ?? readDraft(userId);
		if (!d) return;
		({ amount, out, payee, ownCategory, date, notes, received, rate, byRate } = d);
		// An account or a category may be closed, hidden or no longer shared since.
		if (accounts.some((a) => a.id === d.accountId)) accountId = d.accountId;
		if (accounts.some((a) => a.id === d.toId)) toId = d.toId;
		category = nameOf(d.category) ? d.category : '';
		if (!category) ownCategory = false;
		ownSign = out === incoming(category);
		if (from) return; // Still being typed: the next digit goes on from here.
		untyped = amount !== ''; // As over a selected figure: the first digit starts a new one.
		kept = true;
	}
	/** What is typed, for the window's own Add when the window is made wider; null when nothing is being added. */
	export function typed(): AddDraft | null {
		if (!open || edit || saving) return null;
		dropDraft(userId); // The window has it now: saved there, it mustn't be offered here again.
		return { amount, out, accountId, payee, toId, category, ownCategory, date, notes, received: fx && otherPaise > 0 ? plainAmount(otherPaise) : received, rate: '', byRate: false };
	}
	function startAgain() {
		const [a, d] = [accountId, today()];
		blank();
		[accountId, date] = [a, d];
	}

	// ── opening: from an account's own page, that account; else the one last used ──
	const ANOTHER_KEY = 'miserly.phone.addAnother';
	let another = $state(false);
	let lists = $state.raw<CaptureLists>({ recent: [], balances: {}, lately: [] });
	$effect(() => {
		const r = request;
		if (!r || r.kind === 'close') return;
		untrack(() => {
			if (open) return;
			blank();
			phoneNotice.clear();
			if (r.row) {
				take(r.row);
				typing = null;
				open = true;
				loadLists();
				return;
			}
			const here = accounts.find((a) => page.url.pathname === `/accounts/${a.id}`);
			accountId = here && !isHolding(here.type) ? here.id : lastAccount(accounts, 'out', base);
			date = today();
			another = readLast(ANOTHER_KEY) === 'on';
			takeUp(carried);
			open = true;
			loadLists();
		});
	});
	function loadLists() {
		fetch('/capture/lists')
			.then((r) => (r.ok ? r.json() : null))
			.then((d: CaptureLists | null) => d && (lists = d))
			.catch(() => {}); // The names are here already; only the balances are missing.
	}
	$effect(() => {
		phoneNotice.inSheet = open;
		return () => (phoneNotice.inSheet = false);
	});
	// A reload or a closed tab would lose what is typed.
	$effect(() => {
		if (!open || !dirty || 'miserlyDesktop' in window) return; // As in PhoneForm.
		const ask = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener('beforeunload', ask);
		return () => window.removeEventListener('beforeunload', ask);
	});

	// ── moving around ────────────────────────────────────────────────────────────
	async function show(v: typeof view) {
		view = v;
		await tick();
		sheet?.focus({ preventScroll: true });
	}
	/** Cancel, the phone's Back, Escape, a tap above the sheet. */
	function back() {
		if (saving) return;
		if (view === 'transfer') void show('payee');
		else if (view !== 'form') void show('form');
		else if (asking) asking = false;
		else if (dirty) asking = true;
		else open = false;
	}
	function throwAway() {
		asking = false;
		open = false;
		if (!edit) dropDraft(userId);
	}

	// ── the keys ─────────────────────────────────────────────────────────────────
	function onkey(k: string) {
		if (typing === 'received') {
			received = pressKey(byRate && otherPaise > 0 ? '' : received, k);
			byRate = false;
		} else if (typing === 'rate') {
			rate = pressKey(byRate ? rate : '', k, 6);
			byRate = true;
		} else {
			amount = pressKey(untyped && k !== 'del' ? '' : amount, k);
			untyped = false;
		}
		clearError(typing === 'rate' ? 'received' : (typing ?? 'amount'));
	}
	const next = $derived.by(() => {
		if (edit) return { label: 'Save', run: () => void save() };
		if (payee === '' && !other) return { label: 'Payee', run: () => void show('payee') };
		if (fx && otherPaise === 0 && typing === 'amount') return { label: out ? 'Received' : 'Sent', run: () => void (typing = 'received') };
		return { label: 'Save', run: () => void save() };
	});
	// A narrow window has a keyboard.
	function onkeydown(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (view !== 'form' || asking || typing === null || t.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
		const key = e.key === 'Backspace' ? 'del' : /^[\d.]$/u.test(e.key) ? e.key : null;
		if (key) onkey(key);
		else if ((e.key === '-' || e.key === '+') && typing === 'amount' && can?.sign !== false) [out, ownSign] = [e.key === '-', true];
		else if (e.key === 'Enter' && t.tagName !== 'BUTTON') next.run();
		else return;
		e.preventDefault();
	}

	// ── the lists ────────────────────────────────────────────────────────────────
	const ORDER = new Map(MODULE_PROFILES.map((p, i) => [p.type, i]));
	const balance = (a: Account) => (lists.balances[a.id] === undefined ? undefined : wholeMoney(m, lists.balances[a.id]!, base));
	const accountItem = (a: Account): PickItem => ({ key: `a:${a.id}`, label: a.listLabel ?? a.label, icon: a.type, note: balance(a), on: a.id === (view === 'account' ? accountId : toId) });
	const bySection = (list: Account[], heading: (type: string) => string): PickGroup[] => {
		const types = [...new Set(list.map((a) => a.type))].sort((x, y) => (ORDER.get(x) ?? 99) - (ORDER.get(y) ?? 99));
		return types.map((t) => ({ heading: heading(t), items: list.filter((a) => a.type === t).map(accountItem) }));
	};
	const nameOf = (id: string | null) => categoryGroups.flatMap((g) => g.categories).find((c) => c.id === id)?.name;
	const payeeItem = (p: Payee): PickItem => ({ key: `p:${p.displayName}`, label: p.displayName, note: nameOf(p.rememberedCategoryId), on: !other && p.displayName === payee });
	const normalize = (s: string) => s.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();

	function payeeGroups(typed: string): PickGroup[] {
		// A row being changed goes only to accounts in its own currency: another needs both amounts.
		const others = accounts.filter((a) => a.id !== accountId && (!edit || a.currency === edit.account.currency));
		const heading = (t: string) => `Transfer ${out ? 'to' : 'from'}: ${sectionLabel(t)}`;
		if (typed === '') {
			const recent = lists.recent.flatMap((n) => payees.find((p) => p.displayName === n) ?? []);
			return [
				{ items: edit && (payee !== '' || isTransfer) ? [{ key: 'p:', label: 'No payee' }] : [] },
				{ items: others.length > 0 ? [{ key: 'transfer', label: `Transfer ${out ? 'to' : 'from'} your own account`, icon: 'transfer', opens: true }] : [] },
				{ heading: recent.length > 0 ? 'Recent' : 'Payees', items: (recent.length > 0 ? recent : payees.slice(0, 7)).map(payeeItem) },
				...bySection(others, heading)
			];
		}
		const known = payees.some((p) => p.nameNormalized === normalize(typed));
		return [
			{ items: bestMatches(payees, (p) => p.displayName, typed).slice(0, 8).map(payeeItem) },
			...bySection(bestMatches(others, (a) => a.label, typed), heading),
			{ heading: known ? undefined : 'New payee', items: known ? [] : [{ key: `p:${typed}`, label: `Add “${typed}”`, icon: 'add' }] }
		];
	}
	function categoryGroupsFor(typed: string): PickGroup[] {
		const item = (c: { id: string; name: string }): PickItem => ({ key: c.id, label: c.name, on: c.id === category });
		if (typed !== '') return [{ items: bestMatches(categoryGroups.flatMap((g) => g.categories), (c) => c.name, typed).map(item) }];
		// Money in starts with what comes in.
		const first = out ? 'spending' : 'income';
		const groups = [...categoryGroups].sort((a, b) => Number(b.kind === first) - Number(a.kind === first));
		const gone = category !== '' && !nameOf(category) && catName ? [{ key: category, label: catName, on: true }] : [];
		return [{ items: [{ key: '', label: isTransfer ? 'No category' : 'Uncategorized', on: category === '' }, ...gone] }, ...groups.map((g) => ({ heading: g.name, items: g.categories.map(item) }))];
	}
	function accountGroupsFor(typed: string): PickGroup[] {
		const list = accounts.filter((a) => a.id !== toId && (!edit || a.currency === edit.account.currency));
		return bySection(typed === '' ? list : bestMatches(list, (a) => a.label, typed), sectionLabel);
	}

	const transferGroupsFor = (typed: string): PickGroup[] => {
		const list = accounts.filter((a) => a.id !== accountId && (!edit || a.currency === edit.account.currency));
		return bySection(typed === '' ? list : bestMatches(list, (a) => a.label, typed), sectionLabel);
	};

	const incoming = (id: string) => categoryGroups.some((g) => g.kind === 'income' && g.categories.some((c) => c.id === id));
	/** A salary is money in without a tap on −/+. */
	function signFor() {
		if (!edit && !other && !ownSign) out = !incoming(category);
	}
	/** The category this payee, or a transfer into this account, had last. */
	function fillCategory() {
		if (edit) {
			// The row's own category stays; only an empty one is filled.
			if (category !== '' || !takesCategory) return;
			ownCategory = false;
		}
		if (!takesCategory) {
			category = '';
			ownCategory = false;
		} else if (!ownCategory) {
			category = (other ? rememberedTransferCategory(transferCategories, self, other, out ? 'out' : 'in') : payees.find((p) => p.nameNormalized === normalize(payee))?.rememberedCategoryId) ?? '';
			if (!nameOf(category)) category = ''; // Hidden since.
		}
	}
	function pickPayee(key: string) {
		if (key === 'transfer') return void show('transfer');
		const value = key.slice(2);
		if (key.startsWith('a:')) [toId, payee] = [value, ''];
		else [toId, payee] = ['', value];
		received = rate = '';
		byRate = false;
		clearError('payee');
		fillCategory();
		signFor();
		if (!edit) typing ??= 'amount';
		void show('form');
	}
	function pickAccount(key: string) {
		const was = self?.currency;
		accountId = key.slice(2);
		// A rate or an amount typed for one pair of currencies means nothing for another.
		if (self?.currency !== was) {
			received = rate = '';
			byRate = false;
		}
		clearError('account');
		if (other) fillCategory();
		void show('form');
	}

	// ── saving ───────────────────────────────────────────────────────────────────
	let saving = $state(false);
	let errors = $state<Record<string, string>>({});
	/** Not a field's fault: it stays above Save until the next try. */
	let problem = $state<{ title: string; text: string } | null>(null);
	function clearError(field: string) {
		if (errors[field]) errors = Object.fromEntries(Object.entries(errors).filter(([k]) => k !== field));
	}
	async function save() {
		if (saving || !open) return; // A doubled tap, on the sheet already saved and closing.
		problem = null;
		errors = {};
		if (edit && !dirty) return void (open = false);
		if (amountPaise === 0) {
			errors = { amount: 'Enter an amount' };
			typing = 'amount';
			return;
		}
		if (fx && otherPaise === 0) {
			errors = { received: `Enter the amount in ${fx.currency}` };
			typing = 'received';
			return;
		}
		if (edit) return void saveChanges(edit);
		saving = true;
		const typed = plainAmount(amountPaise);
		const what = `${who === '' ? '' : `${who}, `}${m.money(amountPaise, { currency: self?.currency ?? base })}`;
		const body = new FormData();
		const fields = {
			account: accountId, date, notes, category: takesCategory ? category : '',
			payee: other ? `${TRANSFER_PREFIX}${other.label}` : payee,
			transferAccountId: other?.id ?? '',
			outflow: out ? typed : '', inflow: out ? '' : typed,
			received: fx ? plainAmount(otherPaise) : '',
			moveStart: early && moveStart ? '1' : ''
		};
		for (const [k, v] of Object.entries(fields)) body.set(k, v);
		try {
			const res = await fetch('/capture?/addTransaction', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
			const result = deserialize<{ txId?: string }, { errors?: Record<string, string> }>(await res.text());
			if (result.type === 'success') {
				rememberAccount(out ? 'out' : 'in', accountId);
				dropDraft(userId);
				await invalidateAll();
				if (another) {
					blank();
					loadLists();
				} else {
					open = false;
					dropDraft(userId);
				}
				phoneNotice.saved(what, result.data?.txId);
			} else if (result.type === 'failure') {
				const { outflow, inflow, _, ...rest } = result.data?.errors ?? {};
				errors = { ...rest, ...(outflow || inflow ? { amount: outflow ?? inflow! } : {}) };
				if (_) problem = { title: 'Not saved.', text: _ };
			} else {
				await followOtherResult(result, {
					here: page.url,
					navigate: (to) => goto(to),
					showError: (text) => (problem = { title: 'Not saved.', text }),
					message: 'What you typed is still here. Try again.'
				});
			}
		} catch {
			typing = null;
			problem = { title: "Not saved: this phone can't reach Miserly.", text: 'What you typed is still here. Save again once it can.' };
		} finally {
			saving = false;
		}
	}
	const what = $derived(`${who}, ${m.money(amountPaise, { currency: self?.currency ?? base })}`);
	async function saveChanges(r: EditRow) {
		saving = true;
		const mine = changes;
		try {
			const fields = Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, v === null ? '' : String(v)]));
			const a = await postAction('/transactions?/saveTx', { txId: r.id, expectedUpdatedAt: r.updatedAt, ...fields });
			if (a.ok) {
				// "A transfer to SBI is back to ..."
				const [said, name, ccy] = [what, isTransfer || payee ? who.charAt(0).toUpperCase() + who.slice(1) : '', self?.currency ?? base];
				const undo = a.data.undo as EditUndo | null | undefined;
				await refreshInPlace();
				open = false;
				phoneNotice.changed(`Saved ${said}`, r.id, accountId, undo ? { token: undo.token, done: undoWords(undo, name, m, ccy).done } : null);
			} else if (a.status === 409) {
				// Someone changed it first: show it as it is now, with what was typed here still on it.
				const now = await readRow(r.id);
				if (!now) return void (problem = { title: 'Not saved.', text: `${GONE}.` });
				take(now);
				reapply(mine);
				problem = { title: 'Someone changed this first.', text: 'It shows what they saved, with your change on it. Save again to keep yours.' };
			} else {
				const { _, ...rest } = a.errors;
				errors = rest;
				if (_) problem = { title: 'Not saved.', text: _.endsWith('.') ? _ : `${_}.` };
			}
		} catch {
			typing = null;
			problem = { title: "Not saved: this phone can't reach Miserly.", text: 'What you typed is still here. Save again once it can.' };
		} finally {
			saving = false;
		}
	}
	function reapply(c: RowChange) {
		if (c.accountId !== undefined) accountId = c.accountId;
		if (c.otherId !== undefined) [toId, payee] = [c.otherId, ''];
		if (c.payee !== undefined) [toId, payee] = ['', c.payee];
		if (c.categoryId !== undefined) category = c.categoryId ?? '';
		if (c.amountPaise !== undefined) [amount, out] = [plainAmount(Math.abs(c.amountPaise)), c.amountPaise < 0];
		if (c.date !== undefined) date = c.date;
		if (c.notes !== undefined) notes = c.notes;
	}
	/** Duplicate and Delete are about the row as it is saved, so they go once something is changed. */
	async function act(kind: 'duplicate' | 'remove') {
		if (saving || !edit || !open) return;
		saving = true;
		const done = await actOnRow(kind, { id: edit.id, accountId: edit.account.id, updatedAt: edit.updatedAt, what, pair: pair !== null && pair.state !== 'left' });
		saving = false;
		if (done) open = false;
	}
	const row = 'flex min-h-13 w-full items-center gap-3 border-b border-divider px-4 py-1 text-left text-touch';
	const caret = 'ml-0.5 inline-block w-0.5 bg-brand-mark align-middle';
</script>

{#snippet fault(field: string)}
	{#if errors[field]}<p class="flex items-center gap-1.5 px-4 pt-1.5 text-body text-neg" role="alert"><CircleAlert size={16} class="flex-none" aria-hidden="true" />{errors[field]}</p>{/if}
{/snippet}
{#snippet opens(label: string, value: string, placeholder: string, to: typeof view, field: string, swap = false, aside = '')}
	<button type="button" class="{row} active:bg-control-hover {errors[field] ? 'border-b-2 border-b-neg' : ''}" onclick={() => void show(to)}>
		<span class="flex-none text-text-muted">{label}</span>
		<span class="flex min-w-0 flex-1 items-center justify-end gap-1 {value ? '' : 'text-text-muted'}">
			{#if swap}<ArrowLeftRight size={16} class="flex-none text-text-muted" aria-hidden="true" />{/if}<span class="min-w-0 truncate">{value || placeholder}</span>{#if aside}<span class="flex-none text-body text-text-muted">{aside}</span>{/if}
		</span>
		<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />
	</button>
	{@render fault(field)}
{/snippet}
{#snippet still(label: string, value: string, swap = false, num = false)}
	<div class={row}>
		<span class="flex-none text-text-muted">{label}</span>
		<span class="flex min-w-0 flex-1 items-center justify-end gap-1 text-text-muted {num ? 'num' : ''}">{#if swap}<ArrowLeftRight size={16} class="flex-none" aria-hidden="true" />{/if}<span class="min-w-0 truncate">{value}</span></span>
	</div>
	{@render fault(label.toLowerCase())}
{/snippet}
{#snippet figure(label: string, value: string, placeholder: string, field: 'received' | 'rate', after = '')}
	<button type="button" class="{row} {typing === field ? 'border-b-2 border-b-brand-mark' : ''}" onclick={() => (typing = field)}>
		<span class="flex-none text-text-muted">{label}</span>
		<span class="num min-w-0 flex-1 truncate text-right {value ? '' : 'text-text-muted'}">{value || placeholder}{#if typing === field}<i class="{caret} h-5"></i>{/if}{after}</span>
	</button>
	{@render fault(field)}
{/snippet}

<PhoneFull {open} onback={back} {onkeydown} bind:ref={sheet}>
	{#if view === 'payee'}
		<PhonePick title="Payee" placeholder="Payee or account" groups={payeeGroups} onpick={pickPayee} onback={back} maxlength={TEXT_LIMITS.payee} />
	{:else if view === 'transfer'}
		<PhonePick title={out ? 'Transfer to' : 'Transfer from'} placeholder="Search accounts" groups={transferGroupsFor} onpick={pickPayee} onback={back} />
	{:else if view === 'category'}
		<PhonePick title="Category" placeholder="Search categories" groups={categoryGroupsFor} onback={back}
			onpick={(id) => {
				category = id;
				ownCategory = id !== '';
				signFor();
				clearError('category');
				void show('form');
			}} />
	{:else if view === 'account'}
		<PhonePick title="Account" placeholder="Search accounts" groups={accountGroupsFor} onpick={pickAccount} onback={back} />
	{:else if view === 'date'}
		<PhoneDate value={date} todayIso={today()} onback={back}
			onpick={(iso) => {
				date = iso;
				clearError('date');
				void show('form');
			}} />
	{:else}
		<PhoneTop title={edit ? 'Edit transaction' : 'Add transaction'} oncancel={back} action={edit && !Object.values(can!).includes(true) ? undefined : { label: 'Save', run: () => void save(), busy: saving }} />
		{#if can?.why}
			<p class="flex flex-none items-start gap-2.5 bg-warn-weak px-4 py-2.5"><Info size={20} class="flex-none text-warn" aria-hidden="true" /><span>{can.why}</span></p>
		{/if}
		{#if kept}
			<div class="flex flex-none items-center gap-2 border-b border-divider bg-surface-2 pr-1 pl-4 text-body" role="status"><span class="min-w-0 flex-1 py-2">You typed this earlier and didn't save it.</span><button type="button" class="h-11 flex-none px-3 font-semibold" onclick={startAgain}>Start again</button></div>
		{/if}
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
			<button type="button" disabled={can?.amount === false} class="block w-full px-4 pt-3 pb-2 text-center" onclick={() => { if (typing !== 'amount') untyped = edit !== null; typing = 'amount'; }}>
				<span class="num block truncate font-display {shownAmount.length > 14 ? 'text-title' : 'text-entry'}"><span class={typing === 'amount' && untyped ? 'rounded-control bg-brand-weak' : ''}>{shownAmount}</span>{#if typing === 'amount'}<i class="{caret} h-8.5"></i>{/if}</span>
				<span class="block text-body text-text-muted">{kind}</span>
				{#if edit && signed !== edit.amountPaise}
					<span class="num block text-body text-text-muted">Was {(out ? edit.amountPaise < 0 : edit.amountPaise > 0) ? m.money(Math.abs(edit.amountPaise), { currency: edit.account.currency }) : m.signedMoney(edit.amountPaise, { currency: edit.account.currency })}</span>
				{:else if edit?.share && !isTransfer}
					<span class="num block text-body text-text-muted">Your share {formatShare(edit.share.bp)}, {m.money(edit.share.paise, { currency: edit.account.currency })}</span>
				{/if}
				{#if edit && pair?.state === 'open'}<span class="block text-body text-text-muted">Changes both accounts</span>{/if}
			</button>
			{#if typing === 'amount'}<PhoneSay text={`${spokenAmount(shownAmount)}, ${kind}`} />{/if}
			{#if errors.amount}<div class="-mt-1 flex justify-center pb-1">{@render fault('amount')}</div>{/if}
			{#if can?.payee === false}{@render still('Payee', isTransfer ? otherName : payee || 'No payee', isTransfer)}{:else}{@render opens('Payee', other ? other.label : payee, edit ? 'No payee' : 'Payee or account', 'payee', 'payee', !!other)}{/if}
			{#if pair?.currency && pair.amountPaise !== null}
				{@render still(out ? 'Received' : 'Sent', m.money(Math.abs(pair.amountPaise), { currency: pair.currency }), false, true)}
				{#if amountPaise > 0}{@render still('Rate', `${typedMoney(m, rateText(amountPaise, Math.abs(pair.amountPaise), self?.currency === base ? 'here' : 'there'), self?.currency === base ? self.currency : pair.currency)} for ${m.money(100, { currency: self?.currency === base ? pair.currency : (self?.currency ?? base) }).replace('.00', '')}`, false, true)}{/if}
			{/if}
			{#if fx}
				{@render figure(out ? 'Received' : 'Sent', byRate ? (otherPaise ? m.money(otherPaise, { currency: fx.currency }) : '') : received ? typedMoney(m, received, fx.currency) : '', `Amount in ${fx.currency}`, 'received')}
				{@render figure('Rate', byRate ? typedMoney(m, rate, perCcy) : otherPaise && amountPaise ? typedMoney(m, rateText(amountPaise, otherPaise, per), perCcy) : '', perCcy, 'rate', ` for ${m.money(100, { currency: oneCcy }).replace('.00', '')}`)}
			{/if}
			{#if takesCategory && can?.category === false}{@render still('Category', catName ?? (isTransfer ? 'No category' : 'Uncategorized'))}{:else if takesCategory}{@render opens('Category', catName ?? '', isTransfer ? 'No category' : 'Uncategorized', 'category', 'category')}{/if}
			{#if can?.account === false}{@render still('Account', self?.label ?? '')}{:else}{@render opens('Account', self?.label ?? '', 'Choose an account', 'account', 'account', false, self?.shared ? 'shared' : '')}{/if}
			{#if can?.date === false}{@render still('Date', formatDate(date))}{:else}{@render opens('Date', formatDate(date), '', 'date', 'date')}{/if}
			{#if early}
				<p class="px-4 pt-2 text-body text-text-muted" role="status">{early.text}</p>
				<label class={row}><span class="flex-1">{early.move}</span><Switch bind:checked={moveStart} /></label>
			{/if}
			{#if can?.notes === false}{@render still('Notes', notes || 'None')}{:else}
			<label class={row}>
				<span class="flex-none text-text-muted">Notes</span>
				<input type="text" bind:value={notes} maxlength={TEXT_LIMITS.note} placeholder="Optional" autocomplete="off" enterkeyhint="done" onfocus={() => (typing = null)} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} class="h-10 min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-text-muted" />
			</label>
			{@render fault('notes')}
			{/if}
			{#if edit?.enteredBy}{@render still('Entered by', edit.enteredBy)}{/if}
			{#if edit && !dirty && typing === null && (can?.duplicate || can?.remove)}
				<div class="flex flex-col gap-2 px-4 pt-4">
					{#if can.duplicate}<Button variant="outline" class="h-12" disabled={saving} onclick={() => void act('duplicate')}><Copy class="size-5" aria-hidden="true" />Duplicate</Button>{/if}
					{#if can.remove}<Button variant="outline" class="h-12 text-neg" disabled={saving} onclick={() => void act('remove')}><Trash2 class="size-5" aria-hidden="true" />Delete</Button>{/if}
				</div>
			{/if}
			{#if !edit && (payee !== '' || other)}
				<label class="{row} border-b-0">
					<span class="flex-1 text-text-muted">Add another after this</span>
					<Switch
						bind:checked={another}
						onCheckedChange={(on) => {
							try {
								localStorage.setItem(ANOTHER_KEY, on ? 'on' : 'off');
							} catch {
								// Storage unavailable: it starts off next time.
							}
						}}
					/>
				</label>
			{/if}
		</div>
		{#if problem}
			<p class="flex flex-none items-start gap-2.5 bg-warn-weak px-4 py-2.5" role="alert"><CircleAlert size={20} class="flex-none text-warn" aria-hidden="true" /><span><b class="font-semibold">{problem.title}</b> {problem.text}</span></p>
		{/if}
		{#if typing}
			<PhoneKeypad {onkey} onsign={typing === 'amount' && can?.sign !== false ? () => ([out, ownSign] = [!out, true]) : undefined} go={next} busy={saving} />
		{:else}
			<div class="flex-none border-t border-divider bg-ground px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
				{#if edit && !Object.values(can!).includes(true)}<Button class="h-12 w-full" onclick={back}>Close</Button>{:else}<Button class="h-12 w-full" disabled={saving} onclick={() => void save()}>Save</Button>{/if}
			</div>
		{/if}
		{#if open}<PhoneToast class="bottom-64" />{/if}
	{/if}
</PhoneFull>

<PhoneSheet bind:open={asking} title={edit ? 'Throw this change away?' : 'Throw this away?'}>
	<p class="px-4 pb-4 text-body">{#if edit}{edit.payeeName ?? (edit.transfer ? 'This transfer' : 'It')} {changes.amountPaise === undefined ? 'stays as it was' : `is still ${m.money(Math.abs(edit.amountPaise), { currency: edit.account.currency })}`} until you save.{:else}{amountPaise > 0 ? `${m.money(amountPaise, { currency: self?.currency ?? base })}${payee || other ? ` ${out ? 'to' : 'from'} ${other?.label ?? payee}` : ''}` : 'This transaction'} hasn't been saved.{/if}</p>
	<div class="flex flex-col gap-2 px-4">
		<Button class="h-12" onclick={() => (asking = false)}>Keep typing</Button>
		<Button variant="outline" class="h-12 text-neg" onclick={throwAway}>Throw away</Button>
	</div>
</PhoneSheet>
