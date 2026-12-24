<!--
	PhoneImport.svelte: the import from Actual on a phone (the set): the window's wide table as a list, one
	account a row. The box ticks it, the rest of the row opens its choices. What it does is the window's own
	(actual-import.svelte.ts); nothing is written until Import.
-->
<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { Check, ChevronRight, CircleAlert, FileUp, RotateCcw } from '@lucide/svelte';
	import { ActualImport, depositLabel, nameList, plural, type ImportLogEntry } from '$lib/actual-import.svelte';
	import ColourIcon from '$lib/components/ColourIcon.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import { formatDate } from '$lib/dates';
	import { useMoney } from '$lib/format-context';
	import { wholeMoney } from '$lib/phone';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { historySettled } from '$lib/phone-history.svelte';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import PhoneAsk from './PhoneAsk.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { imports }: { imports: ImportLogEntry[] } = $props();
	const m = useMoney();
	const im = new ActualImport();
	type Account = NonNullable<typeof im.preview>['accounts'][number];

	let input = $state<HTMLInputElement | null>(null);
	/** What the sheet shows over its list: an account's choices, one of them, or what a group counts as. */
	let view = $state<null | { of: 'account' | 'addAs' | 'deposits' | 'group'; id: string }>(null);
	/** The choices as the file came, to ask before they are lost. */
	let fresh = '';
	const now = $derived(JSON.stringify([im.choices, im.groupKinds]));
	const account = $derived(view && view.of !== 'group' ? im.preview?.accounts.find((a) => a.actualId === view!.id) : undefined);
	const choice = $derived(account && im.choices[account.actualId]);
	const group = $derived(view?.of === 'group' ? im.preview?.transferGroups.find((g) => g.actualId === view!.id) : undefined);

	async function openFile() {
		const f = input?.files?.[0];
		if (!f) return;
		view = null;
		await im.openFile(f);
		fresh = JSON.stringify([im.choices, im.groupKinds]);
		if (input) input.value = '';
	}
	async function run() {
		phoneNotice.clear();
		if (!(await im.run())) return;
		phoneNotice.show(im.done!.replace(/\.$/u, ''), null, () => imports[0]?.canUndo && ask(imports[0]));
	}
	function back() {
		if (!view) return;
		view = view.of === 'addAs' || view.of === 'deposits' ? { of: 'account', id: view.id } : null;
	}

	const whole = (paise: number) => wholeMoney(m, paise, im.preview?.currency);
	/** The line under an account: what it comes in as, or what it needs. */
	function note(a: Account): { text: string; tone: string } {
		const c = im.choices[a.actualId]!;
		if (a.startsAfterToday) return { text: 'Starts after today', tone: 'text-warn' };
		if (!c.include) return { text: 'Left out', tone: '' };
		if (a.existing) return { text: `Already here${a.existing.closed ? ', closed' : ''}`, tone: '' };
		if (im.clash(a.actualId)) return { text: c.name.trim() === '' ? 'Give it a name' : 'Rename it: that name is taken', tone: 'text-neg' };
		const as = im.options.get(c.addAs);
		if (!as) return { text: 'Choose what it is added as', tone: 'text-warn' };
		if (a.comesInOpen) return { text: 'Comes in open: it has money or rows after today', tone: 'text-warn' };
		return { text: `Add as ${as.label}`, tone: '' };
	}

	const post = new PhonePost();
	let undoing = $state.raw<ImportLogEntry | null>(null);
	let asking = $state(false);
	let refused = $state<string | null>(null);
	function ask(i: ImportLogEntry) {
		phoneNotice.clear();
		[undoing, refused, asking] = [i, null, true];
	}
	async function undo() {
		if (!undoing) return;
		asking = false;
		await historySettled();
		im.done = null;
		if (await post.send('/settings?/undoImport', { importId: undoing.id }, [], 'Not undone')) {
			await refreshInPlace();
			return phoneNotice.show('Import undone');
		}
		refused = typeof post.data.undoError === 'string' ? post.data.undoError : `${post.problem?.title} ${post.problem?.text}`;
	}
	const wrong = $derived(refused ?? (im.open ? null : im.error));
</script>

<h1 class="sr-only">Import from Actual</h1>
<div class="-mx-4 -mt-4">
	{#if wrong}<p class="flex items-start gap-2.5 bg-warn-weak px-4 py-2.5" role="alert"><CircleAlert size={20} class="flex-none text-warn" aria-hidden="true" /><span>{wrong}</span></p>{/if}
	<p class="px-4 pt-4 text-body">In Actual, open Settings, then Export data. Bring the zip it saves to this phone.</p>
	<PhoneGroup label="What comes in" />
	<p class="px-4 text-body">Accounts, transactions, transfers, payees, categories and groups.</p>
	<PhoneGroup label="What is left out" />
	<p class="px-4 text-body">Budgets, rules, schedules, and the cleared and reconciled marks.</p>
	<div class="px-4 pt-4">
		<input bind:this={input} type="file" accept=".zip,application/zip,application/x-zip-compressed" class="sr-only" tabindex="-1" aria-hidden="true" onchange={() => void openFile()} />
		<Button class="h-12 w-full" disabled={im.busy} onclick={() => input?.click()}><FileUp class="size-5" aria-hidden="true" />{im.busy && !im.open ? 'Reading…' : 'Choose the zip'}</Button>
		<p class="pt-3 text-body text-text-muted">You see everything first, and can undo it all from here.</p>
	</div>
	{#if imports.length > 0}
		<PhoneGroup label="Imported" />
		{#each imports as i (i.id)}
			<div class="border-b border-divider px-4 py-2">
				<div class="text-touch [overflow-wrap:anywhere]">{formatDate(i.createdAt.slice(0, 10))}, {i.fileName}</div>
				<div class="text-body text-text-muted">{plural(i.accounts, 'account')}, {plural(i.transactions, 'transaction')}, {plural(i.categories, 'category', 'categories')}, {plural(i.payees, 'payee')}</div>
				{#if i.undo?.refusal}<div class="text-body text-warn">{i.undo.refusal}</div>{/if}
			</div>
			{#if i.canUndo}<div class="px-4 pt-4 pb-2"><Button variant="outline" class="h-12 w-full" disabled={!!i.undo?.refusal || post.busy} onclick={() => ask(i)}><RotateCcw class="size-5" aria-hidden="true" />Undo import</Button></div>{/if}
		{/each}
	{/if}
</div>

{#if undoing}
	{@const typed = undoing.undo?.typedSince ?? 0}
	{@const halves = undoing.undo?.halvesKept ?? 0}
	<PhoneAsk bind:open={asking} title={`Undo the import of ${undoing.fileName}?`} yes="Undo import" no="Keep it" onyes={() => void undo()}>
		This removes the {plural(undoing.accounts, 'account')} it added with all their rows, and the categories and payees it made that nothing else uses.{#if typed > 0}{' '}It also removes {plural(typed, 'row')} typed into those accounts since.{/if}{#if halves > 0}{' '}{plural(halves, 'transfer')} between those accounts and your others {halves === 1 ? 'leaves a transaction' : 'leave transactions'} in the others, with no payee or category.{/if}
	</PhoneAsk>
{/if}

<PhoneForm
	bind:open={im.open}
	title="Import"
	save="Import"
	low={`Import ${plural(im.rowsToAdd, 'transaction')}`}
	onsave={() => void run()}
	dirty={now !== fresh}
	busy={im.busy}
	blocked={im.blocked}
	note={im.blockedReason}
	problem={im.error ? { title: 'Not imported.', text: im.error } : null}
	askTitle="Throw these choices away?"
	ask="Nothing has been imported."
	inside={view !== null || im.busy}
	onleave={back}
>
	{#if im.preview}
		{@const p = im.preview}
		<p class="px-4 pt-3 text-body [overflow-wrap:anywhere]">{im.fileName}{#if p.from && p.to}, {formatDate(p.from)} to {formatDate(p.to)}{/if}. New accounts are made in {p.currency}, your currency for totals. <b class="font-semibold">Nothing is added until you tap Import.</b></p>
		<PhoneGroup label="Accounts in Actual" />
		{#each p.accounts as a (a.actualId)}
			{@const c = im.choices[a.actualId]!}
			{@const n = note(a)}
			<div class="flex min-h-14 border-b border-divider">
				<button type="button" role="checkbox" aria-checked={c.include} aria-label={`Import ${a.name}`} disabled={a.startsAfterToday} class="grid w-13 flex-none place-items-center active:bg-control-hover disabled:opacity-40" onclick={() => (c.include = !c.include)}>
					<span class="grid size-5 place-items-center rounded-control border {c.include ? 'border-transparent bg-primary text-primary-foreground' : 'border-text-muted'}" aria-hidden="true">{#if c.include}<Check size={14} strokeWidth={2.5} />{/if}</span>
				</button>
				<svelte:element this={a.startsAfterToday ? 'div' : 'button'} type={a.startsAfterToday ? undefined : 'button'} role={a.startsAfterToday ? undefined : 'button'} onclick={a.startsAfterToday ? undefined : () => (view = { of: 'account', id: a.actualId })} class="flex min-w-0 flex-1 items-center gap-3 py-1.5 pr-4 text-left {a.startsAfterToday ? '' : 'active:bg-control-hover'}">
					<span class="min-w-0 flex-1"><span class="block truncate text-touch {c.include ? '' : 'text-text-muted'}">{a.existing ? a.existing.name : c.name || a.name}</span><span class="block text-body {n.tone || 'text-text-muted'}">{n.text}</span></span>
					<span class="flex-none text-right"><span class="num block text-touch {c.include ? '' : 'text-text-muted'}">{whole(a.balancePaise)}</span><span class="num block text-body text-text-muted">{plural(a.rows, 'row')}</span></span>
					{#if !a.startsAfterToday}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />{/if}
				</svelte:element>
			</div>
		{/each}
		{#if p.transferGroups.length > 0}
			<PhoneGroup label="Groups used on transfers into investments" />
			{#each p.transferGroups as g (g.actualId)}
				<PhoneField label={`${g.name} counts as`} note={`On transfers into ${nameList(g.holdings)}`} value={im.groupKinds[g.actualId] === 'investments' ? 'Investments' : 'Spending'} onclick={() => (view = { of: 'group', id: g.actualId })} />
			{/each}
		{/if}
		<PhoneGroup label="What comes in" />
		<ul class="px-4 text-body">
			<li>{plural(p.categories, 'category', 'categories')} in {plural(p.groups, 'group')}. Names already here are reused.</li>
			{#if p.hiddenCategories > 0}<li>Hidden categories stay hidden.</li>{/if}
			<li>{plural(im.payeeCount, 'payee')}.</li>
			<li>{plural(im.transfers.pairs, 'transfer')}, each kept as a linked pair.</li>
			{#if im.splitCount > 0}<li>{plural(im.splitCount, 'split')}, each added as its parts.</li>{/if}
			{#if im.transfers.leftOut > 0}<li>{plural(im.transfers.leftOut, 'transfer')} to accounts left out or closed here, one row each. Those go under Transfer to Self, which reports leave out, unless they have a category in Actual.</li>{/if}
			{#if p.alreadyHere}<li>Accounts already here get only their new rows.</li>{/if}
		</ul>
		<PhoneGroup label="What is left out" />
		<ul class="px-4 text-body">
			<li>Budgets, rules and schedules.</li>
			<li>Cleared and reconciled marks.</li>
			{#if p.deletedRows > 0}<li>{plural(p.deletedRows, 'deleted row')}.</li>{/if}
			{#if p.alreadyHere}<li>Changes in Actual to rows imported before.</li>{/if}
		</ul>
	{/if}

	{#snippet page()}
		{#if im.busy}
			<div class="flex h-13 flex-none items-center bg-ground px-5"><Dialog.Title class="text-body-lg font-semibold">Import</Dialog.Title></div>
			<div class="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
				<ColourIcon name="accounts" size={32} />
				<div class="num text-body-lg font-semibold" aria-live="polite">{im.progress ? `Importing ${m.count(im.progress.done)} of ${m.count(im.progress.total)}` : 'Importing…'}</div>
				<div class="text-body text-text-muted">Keep this page open until it's done.</div>
			</div>
			<div class="mx-4 mb-6 h-1 flex-none overflow-hidden rounded-full bg-divider" role="progressbar" aria-label="Importing" aria-valuemin={0} aria-valuemax={im.progress?.total ?? 1} aria-valuenow={im.progress?.done ?? 0}><div class="h-full bg-brand-mark" style="width:{im.progress && im.progress.total > 0 ? Math.round((im.progress.done / im.progress.total) * 100) : 0}%"></div></div>
		{:else if account && choice && view?.of === 'account'}
			{@const as = im.options.get(choice.addAs)}
			{@const taken = im.clash(account.actualId)}
			<PhoneTop title={account.existing?.name ?? account.name} onback={back} />
			<div class="min-h-0 flex-1 overflow-y-auto pb-4">
				<PhoneField label="Import this account">{#snippet end()}<Switch bind:checked={choice.include} aria-label="Import this account" />{/snippet}</PhoneField>
				{#if taken || (!account.existing && choice.name !== account.name)}
					<PhoneField label="Name" input="text" bind:value={choice.name} maxlength={TEXT_LIMITS.name} error={taken ? im.clashReason(account.actualId) : undefined} />
				{/if}
				<PhoneField label="In Actual" value={`${account.inActual}, ${plural(account.rows, 'row')}`} still />
				{#if account.existing}
					<PhoneField label="In Miserly" value={`Already here${account.existing.closed ? ', closed' : ''}`} still />
				{:else}
					<PhoneField label="Add as" value={as?.label ?? ''} placeholder="Choose" onclick={() => (view = { of: 'addAs', id: account.actualId })} />
					{#if as?.holding && account.plainDeposits > 0}
						<PhoneField label="Plain deposits count as" value={depositLabel(choice.deposits)} onclick={() => (view = { of: 'deposits', id: account.actualId })} />
						<p class="px-4 pt-1.5 pb-2 text-body text-text-muted">Deposits typed without a transfer. Money put in counts as Invested; Return counts as growth.</p>
					{/if}
				{/if}
				{#if as?.assetHolding}<PhoneField label="Invested" value={whole(choice.deposits === 'moneyIn' ? account.investedIfMoneyIn : account.investedIfReturn)} num still />{/if}
				<PhoneField label="Value" value={whole(account.balancePaise)} num still />
				{#if account.comesInOpen}<p class="px-4 pt-1.5 text-body text-warn">Closed in Actual. It comes in open: it has money or rows after today.</p>{/if}
			</div>
		{:else if account && choice && view?.of === 'addAs'}
			<PhoneTop title="Add as" onback={back} />
			<div class="min-h-0 flex-1 overflow-y-auto pb-4">
				{#each im.optionGroups as g (g.group)}
					<PhoneGroup label={g.group} />
					{#each g.items as o (o.key)}<PhoneOption label={o.label} on={o.key === choice.addAs} onclick={() => { im.addAs(account.actualId, o.key); back(); }} />{/each}
				{/each}
			</div>
		{:else if account && choice}
			<PhoneTop title="Plain deposits count as" onback={back} />
			<PhoneOption label="Return" note="Growth" on={choice.deposits === 'return'} onclick={() => { choice.deposits = 'return'; back(); }} />
			<PhoneOption label="Money put in" note="Counts as Invested" on={choice.deposits === 'moneyIn'} onclick={() => { choice.deposits = 'moneyIn'; back(); }} />
		{:else if group}
			<PhoneTop title={`${group.name} counts as`} onback={back} />
			<PhoneOption label="Spending, as in Actual" on={im.groupKinds[group.actualId] !== 'investments'} onclick={() => { im.groupKinds[group.actualId] = 'spending'; back(); }} />
			<PhoneOption label="Investments" on={im.groupKinds[group.actualId] === 'investments'} onclick={() => { im.groupKinds[group.actualId] = 'investments'; back(); }} />
		{/if}
	{/snippet}
</PhoneForm>
