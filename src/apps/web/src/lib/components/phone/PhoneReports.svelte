<!--
	PhoneReports.svelte: Reports on a phone (the set). One shape for all three: the figure, the chart, the
	list, and the whole table a page behind it. A tap on a month shows that month alone, in the figure, the
	chart and the list; the same tap brings the period back. The month is in the address (`on`), so Back
	finds it as it was. A category, a payee, Income and Spending open as pages of their own, over the same
	figures, and the figure there is the one that was tapped.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Figure from '$lib/components/Figure.svelte';
	import LinkSwitch from '$lib/components/LinkSwitch.svelte';
	import StackedBars from '$lib/components/StackedBars.svelte';
	import { Button } from '$lib/components/ui/button';
	import { formatPercent, flowToneClass, levelToneClass, toneClass } from '$lib/format';
	import { useMoney } from '$lib/format-context';
	import { moduleColour, sectionLabel } from '$lib/modules';
	import { monthName, monthShort } from '$lib/dates';
	import { signedWhole, wholeMoney } from '$lib/phone';
	import { historySettled } from '$lib/phone-history.svelte';
	import { onPageAct } from '$lib/phone-page';
	import { averagedMonths, monthlyAverage } from '$lib/reports/average';
	import { NET_INVESTED } from '$lib/reports/labels';
	import { presetLabel, type Preset } from '$lib/reports/period';
	import { savingsRate, savingsRateText } from '$lib/reports/savings-rate';
	import { spendGroupsOf, spendRowsOf, spendSeriesOf } from '$lib/reports/view';
	import { inMonth, monthWords, periodWords, spanWords } from '$lib/reports/words';
	import { OTHER_COLOUR } from '$lib/swatches';
	import type { PageData } from '../../../routes/reports/$types';
	import PhoneChip from './PhoneChip.svelte';
	import PhoneEmpty from './PhoneEmpty.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneReportFilter from './PhoneReportFilter.svelte';
	import PhoneSlice from './PhoneSlice.svelte';
	import PhoneTable, { type TableRow } from './PhoneTable.svelte';
	import PhoneTxList, { type PhoneTx } from './PhoneTxList.svelte';

	let { data, onexport }: { data: PageData; onexport: () => void } = $props();
	const m = useMoney();
	const today = $derived(data.todayIso);
	const thisMonth = $derived(today.slice(0, 7));

	// ── the address ──────────────────────────────────────────────────────────────
	function href(over: Record<string, string | null>): string {
		const p = new URLSearchParams(page.url.searchParams);
		for (const [k, v] of Object.entries(over)) if (v === null) p.delete(k);
			else p.set(k, v);
		return `/reports${p.size > 0 ? `?${p}` : ''}`;
	}
	const CLOSED = { cat: null, payee: null, flow: null, month: null, table: null, on: null };
	/** Another period or view of the same page: it takes the page's place, so Back still leaves it. */
	const change = async (over: Record<string, string | null>) => {
		await historySettled();
		await goto(href(over), { replaceState: true, noScroll: true, keepFocus: true });
	};
	const table = $derived(page.url.searchParams.get('table') === '1');
	const TABS = [
		{ key: 'spending', label: 'Spending' },
		{ key: 'income', label: 'Income and spending' },
		{ key: 'networth', label: 'Net worth' }
	];

	let filtering = $state(false);
	let filterStart = $state<'form' | 'by'>('form');
	function openFilter(at: 'form' | 'by' = 'form') {
		[filterStart, filtering] = [at, true];
	}
	onPageAct({ filter: () => openFilter(), export: () => onexport() });

	// ── the period ───────────────────────────────────────────────────────────────
	const preset = $derived(data.period.preset);
	const lastDay = $derived(data.period.to < today ? data.period.to : today);
	/** Where the data starts, when that is inside the period. */
	const firstDay = $derived(data.earliest && data.earliest > data.period.from && data.earliest <= data.period.to ? data.earliest : data.period.from);
	const words = $derived(periodWords(firstDay, lastDay, today));
	const chip = $derived(preset === 'custom' ? words.replace(/[a-z]{3,}/giu, (w) => (w.toLowerCase() === 'to' ? w : w.slice(0, 3))) : presetLabel(preset, data.yearStart));

	// ── what each tab holds ──────────────────────────────────────────────────────
	const spend = $derived(data.tab === 'spending' ? (data.byMonth ?? data.byPayee) : null);
	const byPayee = $derived(data.tab === 'spending' && data.by === 'payee');
	const rows = $derived(data.tab === 'spending' ? spendRowsOf(data.byMonth, data.byPayee) : []);
	const series = $derived(spend ? spendSeriesOf(rows, spend.months) : []);
	const colourOf = $derived(new Map(series.filter((s) => s.id !== undefined).map((s) => [s.id, s.color])));
	const cash = $derived(data.tab === 'income' ? data.cashflow : null);
	const nw = $derived(data.tab === 'networth' ? data.networth : null);
	const drill = $derived(data.tab === 'networth' ? null : data.drill);

	const months = $derived(spend?.months ?? cash?.bins.map((b) => b.month) ?? nw?.dates.map((d) => d.slice(0, 7)) ?? []);
	const counted = $derived(averagedMonths(months, today));
	const spanned = $derived(counted > 0 ? spanWords(months[0]!, months[counted - 1]!, today) : '');
	/** One month's tick: "Oct", with the year once the months span more than one. */
	const label = (mo: string) => (months.length > 12 ? monthShort(mo) : monthName(mo).slice(0, 3));
	const total = (paise: number) => (m.compact ? m.money(paise, { compact: true }) : wholeMoney(m, paise));

	// ── the month tapped ─────────────────────────────────────────────────────────
	const onParam = $derived(page.url.searchParams.get(drill ? 'month' : 'on'));
	const on = $derived.by(() => {
		const i = onParam === null ? -1 : months.indexOf(onParam);
		return i < 0 ? null : i;
	});
	const tap = (i: number) => void change({ [drill ? 'month' : 'on']: on === i ? null : months[i]! });
	const nameOf = (i: number) => monthWords(months[i]!, today);
	const aloud = (figure: (i: number) => string) => (i: number) => `${nameOf(i)}: ${figure(i)}`;
	const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
	const allOf = $derived(`all ${COUNT[months.length] ?? months.length} months`);
	const hint = $derived(on === null ? 'Tap a month to see it alone.' : nw ? `Tap ${monthName(months[on]!)} again for today.` : `Tap ${monthName(months[on]!)} again for ${allOf}.`);
	const single = $derived(months.length < 2);

	// ── spending ─────────────────────────────────────────────────────────────────
	const amountOf = (r: { byMonth: readonly number[]; totalPaise: number }) => (on === null ? r.totalPaise : (r.byMonth[on] ?? 0));
	const slices = $derived(rows.map((r) => ({ ...r, paise: amountOf(r) })).filter((r) => r.paise !== 0).sort((a, b) => b.paise - a.paise));
	const most = $derived(Math.max(1, ...slices.map((s) => s.paise)));
	/** In words, coloured by meaning (D1 RD9: less spending is good). */
	const versus = $derived.by((): { paise: number; than: string } | null => {
		const d = data;
		if (!spend || d.tab !== 'spending') return null;
		if (on === null) return d.previous.complete ? { paise: spend.totalPaise - d.previous.totalPaise, than: d.previous.label } : null;
		const now = spend.monthTotals[on] ?? 0;
		if (months[on] === thisMonth) return d.lastMonthByThisDay === null || on === 0 ? null : { paise: now - d.lastMonthByThisDay, than: `by this day in ${monthName(months[on - 1]!)}` };
		return on === 0 ? null : { paise: now - (spend.monthTotals[on - 1] ?? 0), than: `in ${monthName(months[on - 1]!)}` };
	});

	// ── income and spending ──────────────────────────────────────────────────────
	const bin = $derived(cash && (on === null ? { incomePaise: cash.totalIncomePaise, expensePaise: cash.totalExpensePaise, netPaise: cash.netPaise, investedPaise: cash.totalInvestedPaise } : cash.bins[on]!));
	const invests = $derived(!!cash?.bins.some((b) => b.investedPaise !== 0));
	const nothing = $derived(cash ? cash.bins.every((b) => b.incomePaise === 0 && b.expensePaise === 0 && b.investedPaise === 0) : false);

	// ── net worth: the section colours, a debt below zero ───────────────────────
	const classes = $derived((nw?.classes ?? []).map((c) => ({ type: c.type, name: sectionLabel(c.type), color: c.side === 'Liability' ? (c.type === 'loan' ? 'var(--neg)' : 'color-mix(in srgb, var(--neg) 55%, transparent)') : moduleColour(c.type), values: c.values })));
	const at = $derived(on ?? months.length - 1);
	const worth = $derived(nw?.netWorth[at] ?? 0);
	const before = $derived(at > 0 ? (nw?.netWorth[at - 1] ?? null) : null);
	const parts = $derived(classes.map((c) => ({ ...c, paise: c.values[at] ?? 0 })).filter((c) => c.paise !== 0).sort((a, b) => b.paise - a.paise));
	const largest = $derived(Math.max(1, ...classes.flatMap((c) => c.values.map(Math.abs))));
	/** The last point is today, or the last day of a period that is over. */
	const worthWhen = $derived(at === months.length - 1 ? `on ${periodWords(lastDay, lastDay, today)}` : `at the end of ${nameOf(at)}`);

	// ── one category, one payee, income or spending ──────────────────────────────
	const one = $derived.by(() => {
		if (!drill) return null;
		if ('flow' in drill && cash) {
			const income = drill.flow === 'income';
			return { word: income ? 'Income' : 'Spent', values: cash.bins.map((b) => (income ? b.incomePaise : b.expensePaise)), colour: income ? 'var(--pos)' : 'var(--neg)', rows: drill.transactions };
		}
		if (!('flow' in drill) && spend) {
			const id = drill.categoryId ?? drill.payeeId;
			return { word: 'Spent', values: rows.find((r) => r.id === id)?.byMonth ?? months.map(() => 0), colour: colourOf.get(id ?? '') ?? OTHER_COLOUR, rows: drill.transactions };
		}
		return null;
	});
	const drilled = $derived(
		(one?.rows ?? []).map((t): PhoneTx => ({
			id: t.id,
			date: t.date,
			name: t.payeeName ?? 'No payee',
			detail: `${t.categoryName ?? 'Uncategorized'}${t.shareBp === null ? '' : `, your share ${m.money(Math.round((Math.abs(t.amountPaise) * t.shareBp) / 10_000), { currency: t.currency })}`}`,
			warn: t.categoryName === null,
			amount: m.signedMoney(t.amountPaise, { currency: t.currency }),
			tone: flowToneClass(t.amountPaise),
			aside: t.accountName,
			currency: t.currency
		}))
	);

	// ── the whole table ──────────────────────────────────────────────────────────
	const running = $derived(months.at(-1) === thisMonth);
	const columns = $derived(months.map((mo, i) => ({ label: months[0]!.slice(0, 4) === months.at(-1)!.slice(0, 4) ? monthName(mo).slice(0, 3) : monthShort(mo), under: i === months.length - 1 && running ? inMonth(mo, today).split(', ')[1]!.replace('the ', '') : undefined })));
	const none = { text: '–', tone: 'text-text-muted' };
	const open = (r: { id: string }, month?: string) => href({ ...CLOSED, [byPayee ? 'payee' : 'cat']: r.id, month: month ?? null });
	const share = (paise: number) => (spend && spend.totalPaise > 0 ? formatPercent(paise / spend.totalPaise) : '–');
	const spendTable = $derived.by((): { rows: TableRow[]; foot: TableRow[] } => {
		if (!spend) return { rows: [], foot: [] };
		return {
			rows: spendGroupsOf(rows).flatMap((g) => {
				const named = !byPayee && !(g.rows.length === 1 && g.rows[0]!.name === g.name);
				return g.rows.map((r, i) => ({
					key: r.id,
					group: named && i === 0 ? g.name : undefined,
					name: r.name,
					href: open(r),
					cells: single ? [] : r.byMonth.map((v, k) => (v ? { text: wholeMoney(m, v), href: open(r, months[k]), said: `${r.name}, ${nameOf(k)}: ${wholeMoney(m, v)}` } : none)),
					held: { total: { text: wholeMoney(m, r.totalPaise) }, average: { text: wholeMoney(m, monthlyAverage(r.byMonth, counted)) }, share: { text: share(r.totalPaise) } }
				}));
			}),
			foot: [{ key: 'total', name: 'Total', cells: single ? [] : spend.monthTotals.map((v) => ({ text: wholeMoney(m, v) })), held: { total: { text: wholeMoney(m, spend.totalPaise) }, average: { text: wholeMoney(m, monthlyAverage(spend.monthTotals, counted)) }, share: { text: '100%' } } }]
		};
	});
	const flowCell = (paise: number, flow: 'income' | 'spending', month: string | null) => ({ text: wholeMoney(m, paise), ...(paise ? { href: href({ ...CLOSED, flow, month }), said: `${flow === 'income' ? 'Income' : 'Spending'}${month ? `, ${monthWords(month, today)}` : ''}: ${wholeMoney(m, paise)}` } : {}) });
	const cashTable = $derived.by((): { rows: TableRow[]; foot: TableRow[] } => {
		if (!cash) return { rows: [], foot: [] };
		const line = (b: { incomePaise: number; expensePaise: number; netPaise: number; investedPaise: number }, month: string | null) => ({
			cells: [flowCell(b.incomePaise, 'income', month), flowCell(b.expensePaise, 'spending', month)],
			held: { net: { text: signedWhole(m, b.netPaise).replace(/^\+/u, ''), under: savingsRate(b.incomePaise, b.netPaise) === null ? undefined : `${savingsRateText(b.incomePaise, b.netPaise)} saved` }, invested: { text: wholeMoney(m, b.investedPaise) } }
		});
		return { rows: [...cash.bins].reverse().map((b) => ({ key: b.month, name: `${monthName(b.month).slice(0, 3)} ${b.month.slice(0, 4)}`, ...line(b, b.month) })), foot: [{ key: 'total', name: 'Total', ...line({ incomePaise: cash.totalIncomePaise, expensePaise: cash.totalExpensePaise, netPaise: cash.netPaise, investedPaise: cash.totalInvestedPaise }, null) }] };
	});
	const short = (paise: number) => m.money(paise, { compact: true });
	const step = (paise: number) => ({ text: m.signedMoney(paise, { compact: true }), tone: toneClass(paise) });
	const worthTable = $derived.by((): { rows: TableRow[]; foot: (TableRow & { quiet?: boolean })[] } => {
		if (!nw) return { rows: [], foot: [] };
		const span = (v: readonly number[]) => (v.at(-1) ?? 0) - (v[0] ?? 0);
		return {
			rows: classes.map((c) => ({ key: c.type, name: c.name, href: `/sections/${c.type}`, cells: c.values.map((v) => ({ text: short(v), tone: levelToneClass(v) })), held: { change: step(span(c.values)) } })),
			foot: [
				{ key: 'net', name: 'Net worth', cells: nw.netWorth.map((v) => ({ text: short(v), tone: levelToneClass(v) })), held: { change: step(span(nw.netWorth)) } },
				{ key: 'change', name: 'Change', quiet: true, cells: nw.netWorth.map((v, i) => (i === 0 ? none : step(v - nw.netWorth[i - 1]!))), held: { change: { text: '' } } }
			]
		};
	});

	const rateless = $derived((spend ?? cash ?? nw)?.rateNeededCurrencies ?? []);
	const empty = $derived((spend !== null && rows.length === 0) || nothing || (nw !== null && nw.classes.length === 0));
</script>

{#snippet rate()}
	{#if rateless.length > 0}
		<p class="mt-1 text-body text-warn">No rate for {rateless.join(', ')}, so this report leaves {rateless.length === 1 ? 'it' : 'them'} out. <a href={`/settings/rates?currency=${rateless[0]}`} class="inline-flex min-h-11 items-center font-semibold">Set rate</a></p>
	{/if}
{/snippet}
{#snippet chips()}
	<div class="flex gap-2">
		<PhoneChip label={chip} onclick={() => openFilter()} />
		{#if data.tab === 'spending' && !drill}<PhoneChip label={byPayee ? 'By payee' : 'By category'} onclick={() => openFilter('by')} />{/if}
	</div>
{/snippet}
{#snippet headline(what: string, paise: number, tone = '')}
	<div class="mt-4 text-caption text-text-muted">{what}</div>
	<div class="num text-display font-normal {tone}"><Figure text={m.money(paise, { compact: m.compact })} /></div>
	{#if m.compact}<div class="num text-body text-text-muted">{m.money(paise)}</div>{/if}
{/snippet}
{#snippet average(values: readonly number[])}
	{#if !single}<div class="text-body text-text-muted"><span class="num">{wholeMoney(m, monthlyAverage(values, counted))}</span> a month, {spanned}</div>{/if}
{/snippet}
{#snippet tableButton()}
	{#if !single}<Button variant="outline" class="mt-4 h-12 w-full" href={href({ ...CLOSED, on: onParam, table: '1' })}>Month by month table</Button>{/if}
{/snippet}

<h1 class="sr-only">Reports</h1>
{#if data.earliest === null}
	<PhoneEmpty icon="reports" title="Nothing to report yet" text="Reports fill in as you add transactions." action={{ label: 'Add transaction', run: () => window.dispatchEvent(new CustomEvent('miserly:quickadd')) }} />
{:else if table}
	<div class="absolute inset-0 flex flex-col">
		<div class="flex-none px-4 py-3 sideways:hidden">{@render chips()}</div>
		{#if rateless.length > 0}<div class="flex-none px-4 pb-2 sideways:hidden">{@render rate()}</div>{/if}
		{#key `${data.tab}${byPayee}${months.join()}`}
			{#if spend}
				<PhoneTable name={byPayee ? 'Payee' : 'Category'} caption={`Spending by ${byPayee ? 'payee' : 'category'}, ${words}`} columns={single ? [] : columns} {...spendTable} held={[{ key: 'total', label: 'Total', long: 'Total' }, ...(single ? [] : [{ key: 'average', label: 'Average', long: 'Average a month' }]), { key: 'share', label: 'Share', long: 'Share of spending' }]} />
			{:else if cash}
				<PhoneTable name="Month" caption={`Income and spending, ${words}`} columns={[{ label: 'Income' }, { label: 'Spending' }]} {...cashTable} held={[{ key: 'net', label: 'Net', long: 'Net' }, ...(invests ? [{ key: 'invested', label: 'Invested', long: NET_INVESTED }] : [])]} />
			{:else if nw}
				<PhoneTable name="Class" caption={`Net worth by class, ${words}`} {columns} {...worthTable} held={[{ key: 'change', label: 'Change', long: 'Change' }]} />
			{/if}
		{/key}
	</div>
{:else if one}
	{@render chips()}
	{@render headline(`${one.word}${on === null ? `, ${words}` : ` ${inMonth(months[on]!, today)}`}`, on === null ? one.values.reduce((s, v) => s + v, 0) : (one.values[on] ?? 0))}
	{@render average(one.values)}
	{@render rate()}
	{#if !single}
		<div class="mt-3"><StackedBars keys={months} labels={months.map(label)} series={[{ name: one.word, color: one.colour, values: one.values }]} height={180} pick={{ on, tap, say: aloud((i) => wholeMoney(m, one.values[i] ?? 0)) }} /></div>
		<p class="mt-1 text-caption text-text-muted">{hint}</p>
	{/if}
	<div class="mt-2">
		{#if drilled.length === 0}<p class="py-3 text-body text-text-muted">No transactions in this period.</p>{:else}<PhoneTxList rows={drilled} todayIso={today} partial />{/if}
	</div>
{:else}
	<LinkSwitch fill fit label="Reports" items={TABS.map((t) => ({ href: `/reports?report=${t.key}`, label: t.label, current: data.tab === t.key }))} />
	<div class="mt-3">{@render chips()}</div>
	{#if empty}
		{@render rate()}
		<PhoneEmpty icon="reports" title={nw ? 'No accounts in this period' : cash ? 'No income or spending in this period' : 'No spending in this period'} text="Pick another period to see more." quiet under action={{ label: 'Change the period', run: () => openFilter() }} />
	{:else if spend}
		{@render headline(on === null ? `Spent, ${words}` : `Spent ${inMonth(months[on]!, today)}`, on === null ? spend.totalPaise : (spend.monthTotals[on] ?? 0))}
		<!-- A month tapped has fewer lines than the whole period: their place is kept, so the chart stays under the finger. -->
		<div class="text-body {single ? '' : 'min-h-[2lh]'}">
		{#if versus}
			<div class="text-body text-pretty {versus.paise < 0 ? 'text-pos' : versus.paise > 0 ? 'text-neg' : 'text-text-muted'}">
				{#if versus.paise === 0}The same as {versus.than}{:else}<span class="num">{wholeMoney(m, Math.abs(versus.paise))}</span> {versus.paise < 0 ? 'less' : 'more'} than {versus.than}{/if}
			</div>
		{/if}
		{@render average(spend.monthTotals)}
		</div>
		{@render rate()}
		{#if !single}
			<div class="mt-3"><StackedBars keys={months} labels={months.map(label)} {series} height={180} pick={{ on, tap, say: aloud((i) => wholeMoney(m, spend.monthTotals[i] ?? 0)) }} /></div>
			<p class="mt-1 text-caption text-text-muted">{hint}</p>
		{/if}
		<div class="mt-2">
			{#each slices as s (s.id)}
				<PhoneSlice href={open(s, on === null ? undefined : months[on])} name={s.name} value={wholeMoney(m, s.paise)} share={s.paise / most} colour={colourOf.get(s.id) ?? OTHER_COLOUR} />
			{/each}
		</div>
		{@render tableButton()}
	{:else if cash && bin}
		{@render headline(on === null ? `Net, ${words}` : `Net ${inMonth(months[on]!, today)}`, bin.netPaise)}
		{#if savingsRate(bin.incomePaise, bin.netPaise) !== null}<div class="text-body">Saved {savingsRateText(bin.incomePaise, bin.netPaise)} of income</div>{/if}
		{@render rate()}
		{#if !single}
			<ul class="mt-3 flex gap-4 text-caption text-text-muted">{#each [['Income', 'bg-pos'], ['Spending', 'bg-neg']] as [l, c] (l)}<li class="flex items-center gap-1.5"><span class="size-2.5 rounded-xs {c}" aria-hidden="true"></span>{l}</li>{/each}</ul>
			<div class="mt-1"><StackedBars grouped keys={months} labels={months.map(label)} series={[{ name: 'Income', color: 'var(--pos)', values: cash.bins.map((b) => b.incomePaise) }, { name: 'Spending', color: 'var(--neg)', values: cash.bins.map((b) => b.expensePaise) }]} height={180} pick={{ on, tap, say: aloud((i) => `income ${wholeMoney(m, cash.bins[i]!.incomePaise)}, spending ${wholeMoney(m, cash.bins[i]!.expensePaise)}`) }} /></div>
			<p class="mt-1 text-caption text-text-muted">{hint}</p>
		{/if}
		<div class="mt-2">
			{#each [['income', 'Income', bin.incomePaise, 'var(--pos)'], ['spending', 'Spending', bin.expensePaise, 'var(--neg)']] as const as [flow, name, paise, colour] (flow)}
				<PhoneSlice href={paise ? href({ ...CLOSED, flow, month: on === null ? null : months[on]! }) : undefined} {name} value={wholeMoney(m, paise)} share={paise / Math.max(1, bin.incomePaise, bin.expensePaise)} {colour} />
			{/each}
			{#if invests}<div class="-mx-4"><PhoneField label={NET_INVESTED} value={wholeMoney(m, bin.investedPaise)} num /></div>{/if}
		</div>
		{@render tableButton()}
	{:else if nw}
		{@render headline(`Net worth ${worthWhen}`, worth, worth < 0 ? 'text-neg' : '')}
		<div class="text-body {nw.netWorth.length > 2 ? 'min-h-[2lh]' : ''}">
		{#if before !== null}<div class="num text-body {toneClass(worth - before)}">{signedWhole(m, worth - before)} {at === months.length - 1 && running ? 'this month' : `in ${nameOf(at)}`}</div>{/if}
		{#if on === null && nw.netWorth.length > 2}<div class="num text-body text-text-muted">{signedWhole(m, worth - nw.netWorth[0]!)} since {monthWords(months[0]!, today)}</div>{/if}
		</div>
		{@render rate()}
		{#if !single}
			<div class="mt-3"><StackedBars keys={months} labels={months.map(label)} series={classes} line={nw.netWorth} height={220} pick={{ on, tap, say: aloud((i) => wholeMoney(m, nw.netWorth[i] ?? 0)) }} /></div>
			<p class="mt-1 text-caption text-text-muted">{hint}</p>
		{/if}
		<div class="mt-2">
			{#each parts as c (c.type)}<PhoneSlice href={`/sections/${c.type}`} name={c.name} value={total(c.paise)} share={Math.abs(c.paise) / largest} colour={c.color} />{/each}
		</div>
		{@render tableButton()}
	{/if}
{/if}

<PhoneReportFilter
	bind:open={filtering}
	start={filterStart}
	{preset}
	from={data.period.from}
	to={data.period.to}
	by={data.tab === 'spending' && !drill ? data.by : null}
	todayIso={today}
	yearStart={data.yearStart}
	onapply={(c) => {
		if (c.by) void change({ ...CLOSED, table: table ? '1' : null, by: c.by === 'payee' ? 'payee' : null });
		else if (c.preset) void change({ preset: c.preset as Preset, from: c.from ?? null, to: c.to ?? null, on: null, month: null });
	}}
/>
