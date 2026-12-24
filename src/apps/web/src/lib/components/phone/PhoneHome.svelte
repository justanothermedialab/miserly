<!--
	PhoneHome.svelte: the Dashboard on a phone (the set): net worth, Assets and Liabilities, what this
	month was spent on, net worth over time, the latest transactions, what you own, and what is shared.
	One column, nothing slides sideways. The figures are the window's own (routes/+page.server.ts).
-->
<script lang="ts">
	import { page } from '$app/state';
	import AllocationDonut from '$lib/components/AllocationDonut.svelte';
	import Figure from '$lib/components/Figure.svelte';
	import LinkSwitch from '$lib/components/LinkSwitch.svelte';
	import NetWorthLine from '$lib/components/NetWorthLine.svelte';
	import Segmented from '$lib/components/Segmented.svelte';
	import SpendingPace from '$lib/components/SpendingPace.svelte';
	import { monthName } from '$lib/dates';
	import { formatShare, slicePercents, toneClass } from '$lib/format';
	import { useMoney } from '$lib/format-context';
	import { sectionLabel } from '$lib/modules';
	import { signedWhole, wholeMoney } from '$lib/phone';
	import { feedRow } from '$lib/phone-rows';
	import { OTHER_COLOUR, rankCss } from '$lib/swatches';
	import type { PageData } from '../../../routes/$types';
	import PhoneCards from './PhoneCards.svelte';
	import PhoneRow from './PhoneRow.svelte';
	import PhoneSlice from './PhoneSlice.svelte';
	import PhoneTxList from './PhoneTxList.svelte';

	let {
		data,
		liquidity,
		classColour
	}: { data: PageData; liquidity: Record<string, { label: string; colour: string }>; classColour: (type: string) => string } = $props();
	const m = useMoney();
	const RANGES = ['1M', '3M', '6M', 'YTD', '1Y', 'ALL'] as const;
	/** A total: whole rupees, or short when the person asked for short amounts. */
	const total = (paise: number) => (m.compact ? m.money(paise, { compact: true }) : wholeMoney(m, paise));

	const figures = $derived(data.summary);
	const chg = $derived(data.history.changeSinceLastMonth);
	const mtd = $derived(data.mtd);
	const today = $derived(`${mtd.month}-${String(mtd.day).padStart(2, '0')}`);
	const spent = $derived(mtd.thisMonth[mtd.thisMonth.length - 1] ?? 0);
	const vsLast = $derived(spent - mtd.lastMonthByThisDay);
	const hasLast = $derived(mtd.lastMonthCumulative.some((v) => v !== 0));

	// This month's categories, largest first, in the colours Reports gives them over its six months.
	const cats = $derived(data.monthCategories ?? []);
	const most = $derived(Math.max(1, ...cats.map((c) => c.paise)));
	const colourOf = (rank: number | null, none: boolean) => (none ? 'var(--text-muted)' : rank === null ? OTHER_COLOUR : rankCss(rank));

	let by = $state<'class' | 'liquidity'>('class');
	const slices = $derived((by === 'class' ? figures.byClass : figures.byLiquidity).filter((s) => s.amountPaise !== 0));
	const labelOf = (k: string) => (by === 'class' ? sectionLabel(k) : (liquidity[k]?.label ?? k));
	const colorOf = (k: string) => (by === 'class' ? classColour(k) : (liquidity[k]?.colour ?? OTHER_COLOUR));
	const pcts = $derived(slicePercents(slices.map((s) => Math.max(0, s.amountPaise))));
	const largest = $derived(Math.max(1, ...slices.map((s) => s.amountPaise)));

	const recent = $derived(data.activity.slice(0, 5).map((r) => feedRow(m, r)));
	const h2 = 'pt-6 pb-1 text-body font-semibold';
</script>

{#snippet rate(currencies: string[], what: string)}
	<p class="mt-2 text-body text-warn">
		No rate for {currencies.join(', ')}, so {what} leaves {currencies.length === 1 ? 'it' : 'them'} out.
		<a href={`/settings?currency=${currencies[0]}`} class="inline-flex min-h-11 items-center font-semibold">Set rate</a>
	</p>
{/snippet}

<h1 class="sr-only">Dashboard</h1>
<div class="text-caption text-text-muted">Net worth</div>
<div class="num text-display font-normal"><Figure text={m.money(figures.netWorthPaise, { compact: m.compact })} /></div>
{#if m.compact}<div class="num text-body text-text-muted">{m.money(figures.netWorthPaise)}</div>{/if}
{#if chg}<div class="num text-body {toneClass(chg.absPaise)}">{signedWhole(m, chg.absPaise)} this month</div>{/if}
{#if figures.rateNeededCurrencies.length > 0}{@render rate(figures.rateNeededCurrencies, 'net worth')}{/if}
<div class="mt-4"><PhoneCards assetsPaise={figures.assetsPaise} liabilitiesPaise={figures.liabilitiesPaise} /></div>

<h2 class={h2}>Spending this month</h2>
<div class="num text-subtitle font-semibold">{total(spent)}</div>
{#if hasLast}
	<div class="text-body text-pretty {vsLast < 0 ? 'text-pos' : vsLast > 0 ? 'text-neg' : 'text-text-muted'}">
		{#if vsLast === 0}The same as by this day in {monthName(mtd.lastMonth)}{:else}<span class="num">{wholeMoney(m, Math.abs(vsLast))}</span> {vsLast < 0 ? 'less' : 'more'} than by this day in {monthName(mtd.lastMonth)}{/if}
	</div>
{/if}
{#each cats.slice(0, 4) as c (c.id)}
	<PhoneSlice href={`/reports?${new URLSearchParams({ cat: c.id, month: mtd.month })}`} name={c.name} value={wholeMoney(m, c.paise)} share={c.paise / most} colour={colourOf(c.rank, c.none)} />
{/each}
{#if cats.length > 4}<PhoneRow href="/reports" name={`All ${cats.length} categories`} />{/if}
{#if spent !== 0 || hasLast}<div class="mt-4">
	<SpendingPace thisMonth={mtd.thisMonth} lastMonth={hasLast ? mtd.lastMonthCumulative : null} thisLabel={monthName(mtd.month)} lastLabel={monthName(mtd.lastMonth)} height={140} />
</div>{/if}

<h2 class={h2}>Net worth over time</h2>
{#if data.history.points.length < 2}
	<p class="text-body text-text-muted">The chart starts after one full month.</p>
{:else}
	<NetWorthLine points={data.history.points} />
{/if}
{#if data.history.rateNeededCurrencies.length > 0}{@render rate(data.history.rateNeededCurrencies, 'this history')}{/if}
{#if data.history.points.length > 1 || page.url.searchParams.has('range')}<div class="mt-3"><LinkSwitch fill label="Range" items={RANGES.map((r) => ({ href: `/?range=${r}`, label: r === 'ALL' ? 'All' : r, current: data.history.timeframe === r }))} /></div>{/if}

<h2 class={h2}>Recent activity</h2>
{#if recent.length === 0}
	<p class="text-body text-text-muted">No activity yet.</p>
{:else}
	<PhoneTxList rows={recent} todayIso={today} />
	<PhoneRow href="/transactions" name="All transactions" />
{/if}

{#if slices.length > 0}
	<h2 class="{h2} pb-2">What you own</h2>
	<Segmented fill bind:value={by} ariaLabel="Group what you own by" options={[{ value: 'class', label: 'By class' }, { value: 'liquidity', label: 'By availability' }]} />
	<div class="mt-3 mb-2 [&_.donut-wrap]:justify-center [&_.legend]:hidden!"><AllocationDonut {slices} {labelOf} {colorOf} /></div>
	{#each slices as s, i (s.key)}
		<PhoneSlice href={by === 'class' ? `/sections/${s.key}` : undefined} name={labelOf(s.key)} pre={s.amountPaise > 0 ? `${(pcts[i] ?? 0).toFixed(1)}%` : undefined} value={wholeMoney(m, s.amountPaise)} share={s.amountPaise / largest} colour={colorOf(s.key)} />
	{/each}
{/if}

{#if figures.sharedLine}
	<h2 class={h2}>Shared with others</h2>
	{#each figures.sharedLine.accounts as a (a.id)}
		<PhoneRow href={`/accounts/${a.id}`} name={a.name} sub={a.side === 'Liability' ? "You're liable for the full amount" : `Your share ${formatShare(a.shareBp)}`} value={wholeMoney(m, a.sharePaise)} aside={`of ${wholeMoney(m, a.fullPaise)}`} />
	{/each}
	<div class="-mx-4 flex min-h-13 items-center justify-between gap-3 border-b border-divider px-4 text-touch"><span class="text-text-muted">Your share of all</span><span class="num">{wholeMoney(m, figures.sharedLine.sharePaise)} of {wholeMoney(m, figures.sharedLine.fullPaise)}</span></div>
{/if}
