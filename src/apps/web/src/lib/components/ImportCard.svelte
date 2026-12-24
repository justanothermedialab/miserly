<!--
	ImportCard (F4): Settings' Import card. "From Actual Budget" opens the zip Actual's
	Export data saves; the preview lists every Actual account with a tick, what it is in Actual, its
	rows, an Add as list (the Add account entries), how plain deposits count on a holding (choice 4
	I-C), Invested and Value; a group used on transfers into holdings gets its kind; a name clash is
	editable. Nothing is written until Import. The card then lists the import with Undo import.
	The file is sent twice (preview, then import with the choices), so nothing is held on the server.
	With `button`, only the "Import from Actual" button shows (the empty dashboard): the same
	file pick and preview, posting to Settings' actions.
-->
<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import * as Card from '$lib/components/ui/card';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Select from '$lib/components/ui/select';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import { useMoney } from '$lib/format-context';
	import { formatDate } from '$lib/dates';
	import { FileArchive, Info, RotateCcw } from '@lucide/svelte';
	import { ActualImport, depositLabel, nameList as list, plural, type ImportLogEntry } from '$lib/actual-import.svelte';

	type LogEntry = ImportLogEntry;

	let {
		imports = [],
		rowCls = '',
		undoError,
		button = false
	}: {
		imports?: LogEntry[];
		rowCls?: string;
		undoError?: string | null;
		/** The empty dashboard's "Import from Actual": the same file pick and preview,
		 *  one button in place of the Settings card. */
		button?: boolean;
	} = $props();

	const fmt = useMoney();
	const im = new ActualImport();
	let fileInput = $state<HTMLInputElement | null>(null);
	let undoing = $state<LogEntry | null>(null);
	async function openFile() {
		const f = fileInput?.files?.[0];
		if (!f) return;
		await im.openFile(f);
		if (fileInput) fileInput.value = '';
	}
</script>

{#snippet chooser(label: string)}
	<input bind:this={fileInput} type="file" accept=".zip,application/zip" class="sr-only" tabindex="-1" aria-hidden="true" onchange={openFile} />
	<Button variant="outline" disabled={im.busy} onclick={() => fileInput?.click()}>
		<FileArchive aria-hidden="true" />{im.busy && !im.open ? 'Reading…' : label}
	</Button>
{/snippet}

{#if button}
	{@render chooser('Import from Actual')}
	{#if im.error && !im.open}<StatusBar intent="error" trigger={im.error} class="basis-full">{im.error}</StatusBar>{/if}
{:else}
<Card.Root class="mt-3">
	<Card.Header class="flex-row items-center justify-between">
		<Card.Title class="text-body">Import</Card.Title>
		<span class="text-caption text-text-muted">Only you</span>
	</Card.Header>
	<Card.Content>
		<div class={rowCls}>
			<div class="min-w-0">
				<div class="text-body">From Actual Budget</div>
				<div class="text-caption text-text-muted">In Actual: Settings, Export data. Open the zip it saves.</div>
			</div>
			{@render chooser('Choose file')}
		</div>
		{#if im.error && !im.open}<StatusBar intent="error" trigger={im.error} class="mt-2">{im.error}</StatusBar>{/if}
		{#if im.done}<StatusBar trigger={im.done} class="mt-2">{im.done}</StatusBar>{/if}
		{#if undoError}<StatusBar intent="error" trigger={undoError} class="mt-2">{undoError}</StatusBar>{/if}

		{#each imports as imp (imp.id)}
			<div class={rowCls}>
				<div class="min-w-0">
					<div class="text-body [overflow-wrap:anywhere]">Imported {formatDate(imp.createdAt.slice(0, 10))} from {imp.fileName}</div>
					<div class="text-caption text-text-muted">
						{plural(imp.accounts, 'account')}, {plural(imp.transactions, 'transaction')}, {plural(imp.categories, 'category', 'categories')}, {plural(imp.payees, 'payee')}
					</div>
					{#if imp.undo?.refusal}<div class="text-caption text-warn">{imp.undo.refusal}</div>{/if}
				</div>
				{#if imp.canUndo}
					<Button variant="outline" disabled={!!imp.undo?.refusal} onclick={() => (undoing = imp)}>
						<RotateCcw aria-hidden="true" />Undo import
					</Button>
				{/if}
			</div>
		{/each}
	</Card.Content>
</Card.Root>
{/if}

{#if undoing}
	<ConfirmDialog
		bind:open={() => undoing !== null, (v) => { if (!v) undoing = null; }}
		title={`Undo the import of ${undoing.fileName}?`}
		action="/settings?/undoImport"
		fields={{ importId: undoing.id }}
		confirmLabel="Undo import"
		onDone={() => void invalidateAll()}
	>
		This removes the {plural(undoing.accounts, 'account')} it added with all their rows, and the categories and payees it made that nothing else uses.
		{#if (undoing.undo?.typedSince ?? 0) > 0}
			It also removes {plural(undoing.undo!.typedSince, 'row')} typed into those accounts since.
		{/if}
		{#if (undoing.undo?.halvesKept ?? 0) > 0}
			{plural(undoing.undo!.halvesKept, 'transfer')} between those accounts and your others {undoing.undo!.halvesKept === 1 ? 'leaves a transaction' : 'leave transactions'} in the others, with no payee or category.
		{/if}
	</ConfirmDialog>
{/if}

<Dialog.Root bind:open={im.open}>
	<Dialog.Content class="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 sm:max-w-[min(64rem,calc(100%-2rem))]" interactOutsideBehavior="ignore">
		{#if im.preview}
			<Dialog.Header>
				<Dialog.Title class="text-subtitle font-semibold">Import from Actual Budget</Dialog.Title>
				<Dialog.Description class="text-body text-text-muted">
					{im.fileName}{#if im.preview.from && im.preview.to}, {formatDate(im.preview.from)} to {formatDate(im.preview.to)}{/if}. New accounts are made in {im.preview.currency}, your currency for totals. Nothing is added until you click Import.
				</Dialog.Description>
			</Dialog.Header>

			<div class="-mx-6 min-h-0 flex-1 overflow-y-auto px-6">
				<table class="data-table auto w-full max-lg:[&_:is(th,td)]:px-2">
					<thead>
						<tr>
							<th class="w-8"><span class="sr-only">Import</span></th>
							<th>Account in Actual</th>
							<th>In Actual</th>
							<th class="num">Rows</th>
							<th>Add as</th>
							<th class="w-40 whitespace-normal max-lg:w-32">Deposits typed without a transfer count as</th>
							<th class="num">Invested</th>
							<th class="num">Value</th>
						</tr>
					</thead>
					<tbody>
						{#each im.preview.accounts as a (a.actualId)}
							{@const c = im.choices[a.actualId]!}
							{@const opt = im.options.get(c.addAs)}
							{@const taken = im.clash(a.actualId)}
							<tr class={c.include ? '' : 'text-text-muted'}>
								<td>
									<Checkbox bind:checked={c.include} disabled={a.startsAfterToday} aria-label={`Import ${a.name}`} />
								</td>
								<td class="min-w-40 max-lg:min-w-32">
									{#if taken}
										<Input bind:value={c.name} aria-label={`Name for ${a.name}`} aria-invalid="true" aria-describedby={`clash-${a.actualId}`} class="h-8" />
										<div id={`clash-${a.actualId}`} class="text-caption text-neg">{im.clashReason(a.actualId)}</div>
									{:else}
										{a.existing ? a.existing.name : c.name}
									{/if}
								</td>
								<td>
									<span class="whitespace-nowrap">{a.inActual}</span>
									{#if a.startsAfterToday}<div class="text-caption text-warn">Starts after today</div>{/if}
									{#if a.comesInOpen}<div class="text-caption text-warn">Comes in open: it has money or rows after today</div>{/if}
								</td>
								<td class="num">{a.rows.toLocaleString('en-IN')}</td>
								<td>
									{#if a.existing}
										<span class="text-text-muted">Already here{a.existing.closed ? ', closed' : ''}</span>
									{:else}
										<Select.Root type="single" value={c.addAs} onValueChange={(v) => im.addAs(a.actualId, v)} disabled={!c.include}>
											<Select.Trigger class="h-8 w-44" aria-label={`Add ${a.name} as`}>{opt?.label ?? 'Choose'}</Select.Trigger>
											<Select.Content>
												{#each im.optionGroups as g (g.group)}
													<Select.Group>
														<Select.GroupHeading>{g.group}</Select.GroupHeading>
														{#each g.items as o (o.key)}<Select.Item value={o.key} label={o.label} />{/each}
													</Select.Group>
												{/each}
											</Select.Content>
										</Select.Root>
									{/if}
								</td>
								<td>
									{#if opt?.holding && a.plainDeposits > 0 && !a.existing}
										<Select.Root type="single" bind:value={c.deposits} disabled={!c.include}>
											<Select.Trigger class="h-8 w-36 max-lg:w-32" aria-label={`Deposits typed without a transfer on ${a.name} count as`}>{depositLabel(c.deposits)}</Select.Trigger>
											<Select.Content>
												<Select.Item value="return" label="Return" />
												<Select.Item value="moneyIn" label="Money put in" />
											</Select.Content>
										</Select.Root>
									{:else}
										<span class="text-text-muted" aria-label="None">–</span>
									{/if}
								</td>
								<td class="num">
									{#if opt?.assetHolding}{fmt.money(c.deposits === 'moneyIn' ? a.investedIfMoneyIn : a.investedIfReturn)}{/if}
								</td>
								<td class="num">{fmt.money(a.balancePaise)}</td>
							</tr>
						{/each}
					</tbody>
				</table>

				{#each im.preview.transferGroups as g (g.actualId)}
					<div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
						<span>The group {g.name} counts as</span>
						<Select.Root type="single" bind:value={im.groupKinds[g.actualId]!}>
							<Select.Trigger class="h-8 w-52" aria-label={`The group ${g.name} counts as`} aria-describedby={`group-${g.actualId}`}>
								{im.groupKinds[g.actualId] === 'investments' ? 'Investments' : 'Spending, as in Actual'}
							</Select.Trigger>
							<Select.Content>
								<Select.Item value="spending" label="Spending, as in Actual" />
								<Select.Item value="investments" label="Investments" />
							</Select.Content>
						</Select.Root>
						<span id={`group-${g.actualId}`} class="basis-full text-caption text-text-muted">It is on transfers into {list(g.holdings)}.</span>
					</div>
				{/each}

				<p class="mt-3 flex gap-2 text-caption text-text-muted">
					<Info class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
					<span>Money put in counts as Invested (EPF's under Salary). Return counts as growth.</span>
				</p>

				<!-- U4: each fact on its own short line, under what comes in and what is left out. -->
				<div class="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
					<section aria-labelledby="import-in">
						<h3 id="import-in" class="text-body font-semibold">What comes in</h3>
						<ul class="mt-2 flex flex-col gap-1 text-body text-text-muted">
							<li>{plural(im.preview.categories, 'category', 'categories')} in {plural(im.preview.groups, 'group')}. Names already here are reused.</li>
							{#if im.preview.hiddenCategories > 0}<li>Hidden categories stay hidden.</li>{/if}
							<li>{plural(im.payeeCount, 'payee')}.</li>
							<li>{plural(im.transfers.pairs, 'transfer')}, each kept as a linked pair.</li>
							{#if im.splitCount > 0}<li>{plural(im.splitCount, 'split')}, each added as its parts.</li>{/if}
							{#if im.transfers.leftOut > 0}
								<li>{plural(im.transfers.leftOut, 'transfer')} to accounts left out or closed here, one row each.</li>
								<li>Those go under Transfer to Self, which reports leave out, unless they have a category in Actual.</li>
							{/if}
							{#if im.preview.alreadyHere}<li>Accounts already here get only their new rows.</li>{/if}
						</ul>
					</section>
					<section aria-labelledby="import-out">
						<h3 id="import-out" class="text-body font-semibold">What is left out</h3>
						<ul class="mt-2 flex flex-col gap-1 text-body text-text-muted">
							<li>Budgets, rules and schedules.</li>
							<li>Cleared and reconciled marks.</li>
							{#if im.preview.deletedRows > 0}<li>{plural(im.preview.deletedRows, 'deleted row')}.</li>{/if}
							{#if im.preview.alreadyHere}<li>Changes in Actual to rows imported before.</li>{/if}
						</ul>
					</section>
				</div>
			</div>

			{#if im.error}<StatusBar intent="error" trigger={im.error}>{im.error}</StatusBar>{/if}
			<Dialog.Footer class="items-center sm:justify-between">
				<span class="text-caption text-text-muted">You can undo the whole import from Settings.</span>
				<div class="flex items-center gap-2">
					{#if im.blockedReason}<span id="import-blocked" class="text-caption {im.clashes > 0 ? 'text-neg' : 'text-text-muted'}">{im.blockedReason}</span>{/if}
					<Button disabled={im.busy || im.blocked} onclick={() => void im.run()} aria-describedby={im.blockedReason ? 'import-blocked' : undefined}>
						{im.busy ? (im.progress ? `Importing ${fmt.count(im.progress.done)} of ${fmt.count(im.progress.total)}` : 'Importing…') : `Import ${plural(im.rowsToAdd, 'transaction')}`}
					</Button>
					<Button variant="outline" onclick={() => (im.open = false)}>Cancel</Button>
				</div>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
