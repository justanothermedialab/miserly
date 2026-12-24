<!--
	PhoneMark.svelte: Update value on a phone (the set), for a holding or a loan, and a value update opened
	to change it. The value is typed on our own keys; what it makes of the last one stands under it, for
	today only: on another day the balance was another one. It posts to the window's own actions (S3).
-->
<script lang="ts">
	import { untrack, tick } from 'svelte';
	import { ChevronRight, CircleAlert, Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { formatDate } from '$lib/dates';
	import { toneClass } from '$lib/format';
	import { useMoney } from '$lib/format-context';
	import { paiseOf, plainAmount, pressKey, typedMoney } from '$lib/keypad';
	import { GONE, actOnRow, phoneEdit, postAction, readRow, type MarkRequest } from '$lib/phone-edit.svelte';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import { undoWords, type EditUndo } from '$lib/undo-words';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneKeypad from './PhoneKeypad.svelte';
	import PhoneSay from './PhoneSay.svelte';
	import PhoneSheet from './PhoneSheet.svelte';
	import PhoneTop from './PhoneTop.svelte';

	const m = useMoney();
	let open = $state(false);
	let view = $state<'form' | 'date'>('form');
	let asking = $state(false);
	let sheet = $state<HTMLElement | null>(null);
	let req = $state.raw<MarkRequest | null>(null);
	let value = $state('');
	let untyped = $state(false); // The first digit starts a new figure.
	let date = $state('');
	let notes = $state('');
	let typing = $state(true);
	let saving = $state(false);
	let errors = $state<Record<string, string>>({});
	let problem = $state<{ title: string; text: string } | null>(null);

	const row = $derived(req?.row);
	const currency = $derived(req?.account.currency ?? 'INR');
	const owed = $derived(!!req?.account.liability);
	/** A figure as it is typed: what a loan owes is typed without a minus. */
	const typedOf = (paise: number) => (owed ? -paise : paise);
	const old = $derived(req ? typedOf(req.nowPaise) : 0);
	const paise = $derived(paiseOf(value));
	const changed = $derived(value === '' ? old > 0 : paise !== old);
	const dirty = $derived(changed || (row ? date !== row.date || notes.trim() !== row.notes.trim() : date !== req?.todayIso));
	/** The balance the value is set against, when it is known: today's, or the one just before the row. */
	const before = $derived(!req ? null : row ? (date === row.date ? row.mark!.beforePaise : null) : date === req.todayIso ? req.nowPaise : null);
	const gap = $derived(value === '' || before === null ? null : typedOf(paise) - before);
	/** Paise only when there are some. */
	const plain = (p: number) => m.money(Math.abs(p), { currency }).replace(/\.00$/u, '');
	const gapText = $derived.by(() => {
		if (gap === null || before === null) return '';
		if (gap === 0) return 'No change';
		const size = plain(gap);
		if (owed) return `${size} ${gap < 0 ? 'more' : 'less'} owed`;
		return `${gap > 0 ? '+' : '−'}${size}${before > 0 ? ` (${gap > 0 ? '+' : '−'}${Math.abs((gap / before) * 100).toFixed(1)}%)` : ''}`;
	});
	const wasText = $derived(!changed || (!row && before === null) ? '' : `Was ${plain(old)}${old < 0 ? (owed ? ' in credit' : ' below zero') : ''}`);
	const shown = $derived(value === '' ? m.money(0, { currency }).replace(/\.00$/u, '') : typing && !untyped ? typedMoney(m, value, currency) : m.money(paise, { currency }));

	const today = () => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	function take(r: MarkRequest) {
		req = r;
		// Nothing owed, or in credit: there is no figure to start from.
		const start = r.account.liability ? -r.nowPaise : r.nowPaise;
		value = start > 0 ? plainAmount(start) : '';
		untyped = value !== '';
		date = r.row?.date ?? r.todayIso;
		notes = r.row?.notes ?? '';
	}
	$effect(() => {
		const r = phoneEdit.mark;
		if (!r) return;
		untrack(() => {
			if (open) return;
			phoneNotice.clear();
			take(r);
			[view, asking, errors, problem, typing] = ['form', false, {}, null, !r.row];
			open = true;
		});
	});
	$effect(() => {
		phoneNotice.inSheet = open;
		return () => (phoneNotice.inSheet = false);
	});
	$effect(() => {
		if (!open || !dirty || 'miserlyDesktop' in window) return; // As in PhoneForm.
		const ask = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener('beforeunload', ask);
		return () => window.removeEventListener('beforeunload', ask);
	});

	async function show(v: typeof view) {
		view = v;
		await tick();
		sheet?.focus({ preventScroll: true });
	}
	function back() {
		if (saving) return;
		if (view !== 'form') void show('form');
		else if (asking) asking = false;
		else if (dirty) asking = true;
		else open = false;
	}
	function onkey(k: string) {
		value = pressKey(untyped && k !== 'del' ? '' : value, k);
		untyped = false;
		errors = {};
	}
	function onkeydown(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (view !== 'form' || asking || !typing || t.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
		const key = e.key === 'Backspace' ? 'del' : /^[\d.]$/u.test(e.key) ? e.key : null;
		if (key) onkey(key);
		else if (e.key === 'Enter' && t.tagName !== 'BUTTON') void save();
		else return;
		e.preventDefault();
	}
	async function save() {
		if (saving || !req) return;
		[errors, problem] = [{}, null];
		if (value === '') {
			errors = { target: owed ? 'Enter what is owed, or 0' : 'Enter a value' };
			typing = true;
			return;
		}
		if (row && !dirty) return void (open = false);
		saving = true;
		const [r, typed] = [req, { value, date, notes }];
		try {
			const url = `/accounts/${r.account.id}?/`;
			const fields = { target: plainAmount(paise), date };
			const a = row
				? await postAction(`${url}editMark`, { ...fields, markId: row.id, expectedUpdatedAt: row.updatedAt, ...(notes.trim() === row.notes.trim() ? {} : { notes }) })
				: await postAction(`${url}mark`, fields);
			if (a.ok) {
				const said = `Updated ${r.account.name}, ${m.money(paise, { currency })}`;
				await refreshInPlace();
				open = false;
				const undo = a.data.undo as EditUndo | null | undefined;
				phoneNotice.changed(said, row?.id ?? null, r.account.id, undo ? { token: undo.token, done: undoWords(undo, r.account.name, m, currency).done } : null);
			} else if (a.status === 409 && row) {
				const now = await readRow(row.id);
				if (!now?.mark) return void (problem = { title: 'Not saved.', text: `${GONE}.` });
				take({ ...r, nowPaise: now.mark.targetPaise, row: now });
				({ value, date, notes } = typed);
				untyped = false;
				problem = { title: 'Someone changed this first.', text: 'Your change is still here. Save again to keep yours.' };
			} else {
				const { _, ...rest } = a.errors;
				errors = rest;
				if (_) problem = { title: 'Not saved.', text: _.endsWith('.') ? _ : `${_}.` };
			}
		} catch {
			typing = false;
			problem = { title: "Not saved: this phone can't reach Miserly.", text: 'What you typed is still here. Save again once it can.' };
		} finally {
			saving = false;
		}
	}
	async function remove() {
		if (saving || !row || !req) return;
		saving = true;
		const done = await actOnRow('remove', { id: row.id, accountId: req.account.id, updatedAt: row.updatedAt, what: `Value update, ${m.money(paise, { currency })}`, pair: false });
		saving = false;
		if (done) open = false;
	}
	const line = 'flex min-h-13 w-full items-center gap-3 border-b border-divider px-4 py-1 text-left text-touch';
</script>

{#snippet fault(field: string)}
	{#if errors[field]}<p class="flex items-center gap-1.5 px-4 pt-1.5 text-body text-neg" role="alert"><CircleAlert size={16} class="flex-none" aria-hidden="true" />{errors[field]}</p>{/if}
{/snippet}

<PhoneFull {open} onback={back} {onkeydown} bind:ref={sheet}>
	{#if view === 'date'}
		<PhoneDate value={date} todayIso={req?.todayIso || today()} onback={back}
			onpick={(iso) => {
				date = iso;
				errors = {};
				void show('form');
			}} />
	{:else}
		<PhoneTop title={row ? 'Edit value update' : 'Update value'} oncancel={back} action={{ label: 'Save', run: () => void save(), busy: saving }} />
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
			<button type="button" class="block w-full px-4 pt-3 pb-2 text-center" onclick={() => { if (!typing) untyped = value !== ''; typing = true; }}>
				<span class="num block truncate font-display {shown.length > 14 ? 'text-title' : 'text-entry'}"><span class={typing && untyped ? 'rounded-control bg-brand-weak' : ''}>{shown}</span>{#if typing}<i class="ml-0.5 inline-block h-8.5 w-0.5 bg-brand-mark align-middle"></i>{/if}</span>
				{#if gapText}<span class="num block text-body {toneClass(gap ?? 0)}">{gapText}</span>{:else}<span class="block text-body text-text-muted">{owed ? 'Owed' : 'Value'} on {formatDate(date)}</span>{/if}
				{#if wasText}<span class="num block text-body text-text-muted">{wasText}</span>{/if}
			</button>
			{#if typing}<PhoneSay text={`${shown}${gapText ? `, ${gapText.replace('−', 'minus ')}` : ''}`} />{/if}
			{#if errors.target}<div class="-mt-1 flex justify-center pb-1">{@render fault('target')}</div>{/if}
			<div class={line}><span class="flex-none text-text-muted">Account</span><span class="min-w-0 flex-1 truncate text-right text-text-muted">{req?.account.name}</span></div>
			<button type="button" class="{line} active:bg-control-hover" onclick={() => void show('date')}>
				<span class="flex-none text-text-muted">Date</span><span class="min-w-0 flex-1 text-right">{date ? formatDate(date) : ''}</span><ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />
			</button>
			{@render fault('date')}
			{#if row}
				<label class={line}>
					<span class="flex-none text-text-muted">Notes</span>
					<input type="text" bind:value={notes} maxlength={TEXT_LIMITS.note} placeholder="Optional" autocomplete="off" enterkeyhint="done" onfocus={() => (typing = false)} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} class="h-10 min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-text-muted" />
				</label>
				{@render fault('notes')}
				{#if !dirty && !typing}
					<div class="px-4 pt-4"><Button variant="outline" class="h-12 w-full text-neg" disabled={saving} onclick={() => void remove()}><Trash2 class="size-5" aria-hidden="true" />Delete</Button></div>
				{/if}
			{/if}
		</div>
		{#if problem}
			<p class="flex flex-none items-start gap-2.5 bg-warn-weak px-4 py-2.5" role="alert"><CircleAlert size={20} class="flex-none text-warn" aria-hidden="true" /><span><b class="font-semibold">{problem.title}</b> {problem.text}</span></p>
		{/if}
		{#if typing}
			<PhoneKeypad {onkey} onclear={() => { value = ''; untyped = false; }} go={{ label: 'Save', run: () => void save() }} busy={saving} />
		{:else}
			<div class="flex-none border-t border-divider bg-ground px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"><Button class="h-12 w-full" disabled={saving} onclick={() => void save()}>Save</Button></div>
		{/if}
	{/if}
</PhoneFull>

<PhoneSheet bind:open={asking} title="Throw this change away?">
	<p class="px-4 pb-4 text-body">{req?.account.name} stays as it was until you save.</p>
	<div class="flex flex-col gap-2 px-4">
		<Button class="h-12" onclick={() => (asking = false)}>Keep typing</Button>
		<Button variant="outline" class="h-12 text-neg" onclick={() => { asking = false; open = false; }}>Throw away</Button>
	</div>
</PhoneSheet>
