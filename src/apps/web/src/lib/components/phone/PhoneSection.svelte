<!--
	PhoneSection.svelte: one section on a phone (the set): the one figure and what it did, a holding
	section's value against money put in with its ranges under it, then the accounts in two lines.
-->
<script lang="ts">
	import Figure from '$lib/components/Figure.svelte';
	import LinkSwitch from '$lib/components/LinkSwitch.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import ValueInvested from '$lib/components/ValueInvested.svelte';
	import { page } from '$app/state';
	import { openAddAccount } from '$lib/add-account';
	import { formatPercent, formatShare, toneClass } from '$lib/format';
	import { useMoney } from '$lib/format-context';
	import { notValuedNote, paidOutNote, updatedAgo, PASSED_ZERO_MESSAGE } from '$lib/holding-notes';
	import { moduleProfile, sectionLabel } from '$lib/modules';
	import { signedWhole, wholeMoney } from '$lib/phone';
	import type { PageData } from '../../../routes/sections/[type]/$types';
	import PhoneEmpty from './PhoneEmpty.svelte';
	import PhoneRow from './PhoneRow.svelte';

	let { data }: { data: PageData } = $props();
	const m = useMoney();
	const RANGES = ['1M', '3M', '6M', 'YTD', '1Y', 'ALL'] as const;
	type Account = PageData['accounts'][number];
	const base = $derived(page.data.baseCurrency as string);
	const pct = (n: number | null) => (n === null ? '' : `${n >= 0 ? '+' : '−'}${Math.abs(n * 100).toFixed(1)}%`);
	const kpi = $derived(data.holdingKpi);

	/** A holding: what went in, and what it made of it. Anything else: what it did this month. */
	function lines(a: Account): { sub: string; value: string; aside?: string; tone?: string } {
		const share = a.shareBp === null ? '' : `, your share ${formatShare(a.shareBp)}`;
		const own = (paise: number) => wholeMoney(m, paise, a.currency);
		if (kpi && a.metrics) {
			const v = a.metrics;
			const sub = `${own(v.costBasisPaise)} ${moduleProfile(a.type)?.paidInOnly ? 'paid in' : 'invested'}${share}`;
			if (moduleProfile(a.type)?.paidInOnly) return { sub, value: own(v.currentValuePaise) };
			if (v.paidOutRate !== null) return { sub, value: own(v.currentValuePaise), aside: `${formatPercent(v.paidOutRate)}, paid out` };
			return { sub, value: own(v.currentValuePaise), aside: pct(v.returnPct), tone: toneClass(v.returnPaise) };
		}
		const sub = `${a.changePaise ? `${signedWhole(m, a.changePaise, a.currency)} this month` : 'No change this month'}`;
		const updated = a.updated?.lastUpdated ? `Updated ${updatedAgo(a.updated.lastUpdated, data.todayIso)}` : undefined;
		const foreign = a.currency !== base && a.basePaise !== null;
		return {
			sub,
			value: foreign ? wholeMoney(m, a.basePaise!) : own(a.balancePaise),
			aside: a.shareBp !== null ? `${formatShare(a.shareBp)} of ${own(a.fullPaise)}` : foreign ? m.money(a.balancePaise, { currency: a.currency }) : updated,
			tone: a.updated?.stale && !foreign && a.shareBp === null ? 'text-warn' : undefined
		};
	}
</script>

{#if data.accounts.length === 0}
	<PhoneEmpty icon={data.profile.type} title={`No ${sectionLabel(data.profile.type).toLowerCase()} yet`} text="Add one and it appears here and in Accounts." action={{ label: 'Add account', run: () => openAddAccount(data.profile.type) }} />
{:else}
<div class="text-caption text-text-muted">{kpi ? 'Value' : 'Balance'}</div>
<div class="num text-display font-normal"><Figure text={m.money(data.totalPaise, { compact: m.compact })} /></div>
{#if kpi}
	<div class="num text-body {toneClass(kpi.returnPaise)}">{signedWhole(m, kpi.returnPaise)}{kpi.returnPct === null ? '' : ` (${pct(kpi.returnPct)})`}{data.annualReturn === null ? '' : `, ${formatPercent(data.annualReturn)} a year`}</div>
	<div class="num text-body text-text-muted">{wholeMoney(m, kpi.investedPaise)} invested</div>
	{#if data.notValued > 0 && data.annualReturn !== null}<div class="text-body text-text-muted">{notValuedNote(data.notValued)}</div>{/if}
	{#if data.paidOut > 0}<div class="text-body text-text-muted">{paidOutNote(data.paidOut)}</div>{/if}
{:else if data.changeBasePaise !== 0}
	<div class="num text-body {toneClass(data.changeBasePaise)}">{signedWhole(m, data.changeBasePaise)} this month</div>
{/if}
{#if data.rateNeeded || kpi?.rateNeeded}<a href="/settings/rates" class="flex min-h-11 items-center text-body font-semibold text-warn">Rate needed</a>{/if}

{#if data.chart && data.chart.points.length >= 2}
	<div class="mt-3">
		<ValueInvested points={data.chart.points} height={180} />
		<div class="mt-3"><LinkSwitch fill label="Range" items={RANGES.map((r) => ({ href: `${page.url.pathname}?range=${r}`, label: r === 'ALL' ? 'All' : r, current: data.chart?.timeframe === r }))} /></div>
	</div>
{/if}

{#each data.accounts.filter((a) => a.updated?.passedZero) as a (a.id)}
	<StatusBar intent="warning" autoDismiss={false} dismissible={false} class="mt-3">{a.name}: {PASSED_ZERO_MESSAGE}</StatusBar>
{/each}

	<div class="mt-3">
		{#each data.accounts as a (a.id)}
			{@const l = lines(a)}
			<PhoneRow href={`/accounts/${a.id}`} icon={a.type} inset={!!a.parentId} name={a.name} sub={l.sub} value={l.value} aside={l.aside} asideTone={l.tone} />
		{/each}
		<PhoneRow icon="add" name="Add account" onclick={() => openAddAccount(data.profile.type)} />
	</div>
{/if}
