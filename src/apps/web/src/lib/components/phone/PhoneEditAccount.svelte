<!--
	PhoneEditAccount.svelte: Edit account on a phone (the set): its name, what it opened with and its details,
	and closing it. Closing an empty account asks first; one that still holds money asks where the money
	goes (F1 RD15). It posts to the window's own actions.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { CircleAlert } from '@lucide/svelte';
	import { AccountForm } from '$lib/account-form.svelte';
	import { page } from '$app/state';
	import { Button } from '$lib/components/ui/button';
	import { closesFor, othersPart } from '$lib/close-shared';
	import { formatDate } from '$lib/dates';
	import { useMoney } from '$lib/format-context';
	import { plainAmount } from '$lib/keypad';
	import { infoValues, moduleProfile, sectionLabel, type InfoField } from '$lib/modules';
	import { reopenAccount } from '$lib/phone-account';
	import { historySettled } from '$lib/phone-history.svelte';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import type { PageData } from '../../../routes/accounts/[id]/$types';
	import PhoneAccountInfo from './PhoneAccountInfo.svelte';
	import PhoneAsk from './PhoneAsk.svelte';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneFigure from './PhoneFigure.svelte';
	import PhoneFoot from './PhoneFoot.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneInfoPage from './PhoneInfoPage.svelte';
	import PhoneKeypad from './PhoneKeypad.svelte';
	import PhonePick, { type PickGroup } from './PhonePick.svelte';
	import PhoneSheet from './PhoneSheet.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { open = $bindable(false), data }: { open?: boolean; data: PageData } = $props();
	const m = useMoney();
	const account = $derived(data.view.account);
	const profile = $derived(moduleProfile(account.type));
	const closed = $derived(account.status !== 'open');
	const owed = $derived(profile?.onboarding === 'cardOutstanding' || profile?.onboarding === 'loanOutstanding');
	const holding = $derived(profile?.onboarding === 'investedValue');
	const opening = $derived(owed ? 'outstanding' : 'opening');
	const openingLabel = $derived(profile?.openingLabel || 'Opening balance');
	const dateLabel = $derived(owed || holding ? 'As of' : 'Opening date');
	const openingShown = $derived(owed ? -account.openingPaise : account.openingPaise);
	const money = (paise: number) => m.money(paise, { currency: account.currency });

	const post = new PhonePost();
	const closing = new PhonePost();
	let form = $state.raw(new AccountForm());
	let was = $state('');
	let view = $state<null | 'date' | 'close' | 'closeTo' | InfoField>(null);
	let to = $state('');
	let [askClose, askLater] = $state([false, false]);

	function fill() {
		const f = new AccountForm();
		f.name = account.name;
		f.currency = account.currency;
		f.date = account.openingDate ?? '';
		if (openingShown !== 0) f.figures[opening] = plainAmount(Math.abs(openingShown));
		f.minus[opening] = openingShown < 0;
		// A figure is typed on our own keys: digits and a point, however it was written before.
		const numbers = new Set((profile?.infoFields ?? []).filter((i) => i.type === 'number').map((i) => i.key));
		f.info = Object.fromEntries(Object.entries(infoValues(account.infoJson)).map(([k, v]) => [k, numbers.has(k) ? v.replace(/[^\d.]/gu, '') : v]));
		form = f;
		was = f.snapshot();
		[view, to, askClose, askLater] = [null, '', false, false];
		post.clear();
		closing.clear();
	}
	$effect(() => {
		if (open) untrack(fill);
	});
	const dirty = $derived(view !== 'close' && view !== 'closeTo' && form.snapshot() !== was);

	async function save() {
		if (form.name.trim() === '') return post.fail('name', 'Give the account a name');
		if (!dirty) return void (open = false);
		const info = Object.fromEntries((profile?.infoFields ?? []).map((f) => [`info_${f.key}`, form.info[f.key] ?? '']));
		const name = form.name.trim();
		if (!(await post.send(`/accounts/${account.id}?/editAccount`, { name, [opening]: form.posted(opening), openingDate: form.date, ...info }, ['name', opening, 'openingDate', ...Object.keys(info)]))) {
			if (post.problem) form.typing = null;
			return;
		}
		await refreshInPlace();
		open = false;
		phoneNotice.show(`Saved ${name}`);
	}

	// ── closing, reopening ──────────────────────────────────────────────────────
	const left = $derived(data.closeBalancePaise);
	const meId = $derived((page.data.user as { id: string } | null)?.id ?? '');
	/** The other people in a shared account, and their part of what is left. */
	const theirs = $derived([othersPart(data.holders, meId, left, money), closesFor(data.holders, meId)].filter(Boolean).join(' '));
	const target = $derived(data.transferTargets.find((t) => t.id === to));
	const across = $derived(!!target && target.currency !== account.currency);
	function startClose() {
		closing.clear();
		if (data.closeUpcoming) askLater = true;
		else if (left === 0) askClose = true;
		else {
			form.typing = null;
			form.figures.other = '';
			[to, view] = ['', 'close'];
		}
	}
	async function close(mode: 'move' | 'adjust' | '') {
		askClose = false;
		await historySettled();
		const name = account.name;
		const other = mode === 'move' && across ? form.posted('other') : '';
		if (mode === 'move' && across && !(Number(other) > 0)) return closing.fail('closeAmount', `Enter the amount in ${target!.currency}`);
		if (!(await closing.send(`/accounts/${account.id}?/close`, { mode, toId: mode === 'move' ? to : '', otherAmount: other }, ['closeTo', 'closeAmount'], 'Not closed'))) {
			form.typing = null;
			if (view !== 'close') post.problem = closing.problem;
			return;
		}
		await refreshInPlace();
		open = false;
		phoneNotice.show(`Closed ${name}`);
	}
	let reopening = $state(false);
	async function reopen() {
		reopening = true;
		const why = await reopenAccount(account.id, money);
		reopening = false;
		if (why === null) open = false;
		else post.problem = { title: 'Not reopened.', text: why };
	}
	const targets = (typed: string): PickGroup[] => {
		const list = data.transferTargets.filter((t) => t.label.toLowerCase().includes(typed.toLowerCase()));
		return [...new Set(list.map((t) => t.type))].map((type) => ({
			heading: sectionLabel(type),
			items: list.filter((t) => t.type === type).map((t) => ({ key: t.id, label: t.label, icon: t.type, note: t.currency === account.currency ? undefined : t.currency, on: t.id === to }))
		}));
	};
	const act = $derived(left > 0 ? 'Move and close' : 'Pay and close');
	const todayIso = $derived(data.view.todayDate);
	const toField = $derived(left > 0 ? 'Move it to' : 'Pay it from');
</script>

<PhoneForm
	bind:open
	title="Edit account"
	onsave={() => void save()}
	{dirty}
	busy={post.busy || closing.busy || reopening}
	problem={post.problem}
	ask={`${account.name} stays as it was until you save.`}
	inside={view !== null}
	onleave={() => { form.typing = null; view = view === 'closeTo' ? 'close' : null; }}
>
	<PhoneField label="Name" input="text" bind:value={form.name} error={post.errors.name} maxlength={TEXT_LIMITS.name} onfocus={() => (form.typing = null)} oninput={() => post.clear('name')} />
	{#if data.openingLocked}
		<PhoneField label="Currency" value={account.currency} still />
		<p class="px-4 pt-1.5 text-body text-text-muted">The starting balance is from before this account was shared with you.</p>
	{:else if closed}
		<PhoneField label={openingLabel} value={money(openingShown)} num still />
		<PhoneField label={dateLabel} value={account.openingDate ? formatDate(account.openingDate) : 'None'} still />
		<PhoneField label="Currency" value={account.currency} still />
		<p class="px-4 pt-1.5 text-body text-text-muted">Reopen to change the opening balance.</p>
	{:else}
		<PhoneFigure {form} field={opening} label={openingLabel} currency={account.currency} placeholder={money(0)} error={post.errors[opening]} />
		<PhoneField label={dateLabel} value={form.date ? formatDate(form.date) : ''} placeholder="None" error={post.errors.openingDate} onclick={() => { form.typing = null; view = 'date'; }} />
		<PhoneField label="Currency" value={account.currency} still />
	{/if}
	<PhoneAccountInfo {form} fields={profile?.infoFields ?? []} currency={account.currency} errors={post.errors} onpick={(f) => { form.typing = null; view = f; }} />
	{#if !dirty && form.typing === null}
		<div class="px-4 pt-4">
			{#if closed}<Button variant="outline" class="h-12 w-full" disabled={reopening} onclick={() => void reopen()}>Reopen account</Button>
			{:else}<Button variant="outline" class="h-12 w-full text-neg" disabled={closing.busy} onclick={startClose}>Close account</Button>{/if}
		</div>
	{/if}

	{#snippet foot()}
		{#if form.typing !== null}
			<PhoneKeypad
				onkey={(k) => { form.key(k); post.clear(form.typing ?? undefined); }}
				onsign={form.typing === opening && !holding ? () => form.flip(opening) : undefined}
				onclear={form.typing === opening && !holding ? undefined : () => form.clear()}
				go={{ label: 'Save', run: () => void save() }}
				busy={post.busy}
			/>
		{:else}<PhoneFoot label="Save" onclick={() => void save()} busy={post.busy} problem={post.problem} />{/if}
	{/snippet}

	{#snippet page()}
		{#if view === 'close'}
			<PhoneTop title={`Close ${account.name}`} oncancel={() => { form.typing = null; view = null; }} />
			<div class="min-h-0 flex-1 overflow-y-auto pb-4">
				<p class="px-4 pt-3 pb-3 text-body">
					{account.name} still {left > 0 ? 'holds' : 'owes'} <span class="num">{money(Math.abs(left))}</span>. {left > 0 ? "Move it to the account it went to. If it's gone, write it off as a loss." : 'Move it to another account, or close with an adjustment that sets the balance to zero.'}
				</p>
				{#if theirs}<p class="px-4 pb-3 text-body">{theirs}</p>{/if}
				<PhoneField label={toField} value={target?.label ?? ''} placeholder="Choose an account" error={closing.errors.closeTo} onclick={() => { form.typing = null; view = 'closeTo'; }} />
				{#if target && across}<PhoneFigure {form} field="other" label={`Amount in ${target.currency}`} currency={target.currency} placeholder="0" error={closing.errors.closeAmount} />{/if}
				<div class="flex flex-col gap-2 px-4 pt-4">
					<Button class="h-12 w-full" disabled={!target || closing.busy} onclick={() => void close('move')}>{act}</Button>
					<Button variant="outline" class="h-12 w-full {left > 0 ? 'text-neg' : ''}" disabled={closing.busy} onclick={() => void close('adjust')}>{left > 0 ? `Write off ${money(left)} as a loss` : 'Close with adjustment'}</Button>
				</div>
			</div>
			{#if closing.problem}<p class="flex flex-none items-start gap-2.5 bg-warn-weak px-4 py-2.5" role="alert"><CircleAlert size={20} class="flex-none text-warn" aria-hidden="true" /><span><b class="font-semibold">{closing.problem.title}</b> {closing.problem.text}</span></p>{/if}
			{#if form.typing !== null}<PhoneKeypad onkey={(k) => { form.key(k); closing.clear('closeAmount'); }} onclear={() => form.clear()} go={{ label: 'Done', run: () => (form.typing = null) }} busy={closing.busy} />{/if}
		{:else if view === 'closeTo'}
			<PhonePick title={toField} placeholder="Search accounts" groups={targets} onback={() => (view = 'close')} onpick={(id) => { to = id; closing.clear(); view = 'close'; if (across) form.type('other'); }} />
		{:else if view === 'date'}
			<PhoneDate title={dateLabel} value={form.date} {todayIso} onback={() => (view = null)} onpick={(iso) => { form.date = iso; post.clear('openingDate'); view = null; }} />
		{:else if view}
			<PhoneInfoPage {form} field={view} {todayIso} onback={() => (view = null)} />
		{/if}
	{/snippet}
</PhoneForm>

<PhoneAsk bind:open={askClose} title={`Close ${account.name}?`} yes="Close account" no="Keep it open" onyes={() => void close('')}>It {account.liability ? 'owes' : 'holds'} nothing now. It leaves your lists and totals, and its transactions stay. You can reopen it.{theirs ? ` ${theirs}` : ''}</PhoneAsk>
<PhoneSheet bind:open={askLater} title={`${account.name} can't be closed yet`}>
	<p class="px-4 pb-4 text-body">{data.closeUpcoming}</p>
	<div class="px-4"><Button variant="outline" class="h-12 w-full" onclick={() => (askLater = false)}>OK</Button></div>
</PhoneSheet>
