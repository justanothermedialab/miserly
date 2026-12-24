<!--
	PhoneReportFilter.svelte: a report's Filter (the set): by category or by payee, the period, or dates of
	your own. A period or a view applies at once and the sheet closes; only your own dates have a button.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import { formatDate } from '$lib/dates';
	import { presetHint, presetLabel, presetsFor, type Preset } from '$lib/reports/period';
	import type { YearStartMonth } from '$lib/currencies';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let {
		open = $bindable(false),
		start = 'form',
		preset,
		from,
		to,
		by,
		todayIso,
		yearStart,
		onapply
	}: {
		open?: boolean;
		/** Opened from the "By category" chip: straight on its page. */
		start?: 'form' | 'by';
		preset: Preset;
		from: string;
		to: string;
		/** Null where there is no such choice (Income and spending, Net worth, one category). */
		by: 'category' | 'payee' | null;
		todayIso: string;
		yearStart: YearStartMonth;
		onapply: (change: { preset?: Preset; from?: string; to?: string; by?: 'category' | 'payee' }) => void;
	} = $props();

	const LIST = $derived(presetsFor(['last3m', 'last6m', 'last12m', 'thisMonth', 'lastMonth', 'thisQuarter', 'lastQuarter', 'thisFY', 'lastFY', 'ytd', 'fytd', 'all'], yearStart));
	let view = $state<'form' | 'by' | 'from' | 'to'>('form');
	let [a, b] = $state(['', '']);
	let sheet = $state<HTMLElement | null>(null);
	$effect.pre(() => {
		if (!open) return;
		[view, a, b] = [start, from, to < todayIso ? to : todayIso];
	});
	async function show(v: typeof view) {
		view = v;
		await tick();
		sheet?.focus({ preventScroll: true });
	}
	const back = () => (view === 'form' || start === 'by' ? void (open = false) : void show('form'));
	const wrong = $derived(a > b ? 'The first date is after the last' : undefined);
	function apply(change: Parameters<typeof onapply>[0]) {
		open = false;
		onapply(change);
	}
</script>

<PhoneFull {open} onback={back} bind:ref={sheet}>
	{#if view === 'by'}
		<PhoneTop title="Spending" {...start === 'by' ? { oncancel: back } : { onback: back }} />
		{#each [['category', 'By category'], ['payee', 'By payee']] as const as [k, label] (k)}<PhoneOption {label} on={by === k} onclick={() => apply({ by: k })} />{/each}
	{:else if view === 'from' || view === 'to'}
		<PhoneDate title={view === 'from' ? 'From' : 'To'} value={view === 'from' ? a : b} {todayIso} onback={back} onpick={(iso) => { if (view === 'from') a = iso; else b = iso; void show('form'); }} />
	{:else}
		<PhoneTop title="Filter" oncancel={back} />
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
			{#if by}<PhoneField label="Spending" value={by === 'payee' ? 'By payee' : 'By category'} onclick={() => void show('by')} />{/if}
			<PhoneGroup label="Period" />
			{#each LIST as p (p)}<PhoneOption label={presetLabel(p, yearStart)} value={presetHint(p, yearStart)} on={preset === p} onclick={() => apply({ preset: p })} />{/each}
			<PhoneGroup label="Your own dates" />
			<PhoneField label="From" value={formatDate(a)} onclick={() => void show('from')} />
			<PhoneField label="To" value={formatDate(b)} error={wrong} onclick={() => void show('to')} />
			<div class="px-4 pt-4"><Button variant="outline" class="h-12 w-full" disabled={!!wrong} onclick={() => apply({ preset: 'custom', from: a, to: b })}>Show these dates</Button></div>
		</div>
	{/if}
</PhoneFull>
