<!-- PhoneDate.svelte: the date's page inside a sheet: Today, Yesterday, then the month. A date that
     can be left out has that first: "Any date" in a filter, "None" for a detail. The month's name opens the
     months, and the year there the years (Windows' own calendar), so a deposit's end is a few taps away. -->
<script lang="ts">
	import { Calendar } from 'bits-ui';
	import { CalendarDate, parseDate } from '@internationalized/date';
	import { Check, ChevronDown, ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { formatDate, monthName } from '$lib/dates';
	import { untrack } from 'svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { value, todayIso, title = 'Date', any = false, none = 'Any date', onpick, onback }: { value: string; todayIso: string; title?: string; any?: boolean; none?: string; onpick: (iso: string) => void; onback: () => void } = $props();
	const yesterday = $derived(parseDate(todayIso).subtract({ days: 1 }).toString());
	const at = $derived(parseDate(value || todayIso));
	/** The month shown; what is picked comes only from a day. */
	let shown = $state(untrack(() => at));
	let zoom = $state<'days' | 'months' | 'years'>('days');
	const YEARS = 12;
	/** Four years back and seven on from the one shown: a deposit's end and an old entry are both there. */
	let firstYear = $state(0);
	const cells = $derived(
		zoom === 'months'
			? Array.from({ length: 12 }, (_, i) => ({ key: i + 1, label: monthName(`2000-${String(i + 1).padStart(2, '0')}`).slice(0, 3), said: `${monthName(`2000-${String(i + 1).padStart(2, '0')}`)} ${shown.year}`, on: value !== '' && at.year === shown.year && at.month === i + 1, now: todayIso.slice(0, 7) === `${shown.year}-${String(i + 1).padStart(2, '0')}` }))
			: Array.from({ length: YEARS }, (_, i) => ({ key: firstYear + i, label: String(firstYear + i), said: String(firstYear + i), on: value !== '' && at.year === firstYear + i, now: todayIso.startsWith(String(firstYear + i)) }))
	);
	function move(by: number) {
		if (zoom === 'years') firstYear += by * YEARS;
		else shown = shown.add({ years: by });
	}
	function zoomIn(key: number) {
		// The first of the month: the 31st isn't in every one.
		if (zoom === 'years') [shown, zoom] = [shown.set({ year: key, day: 1 }), 'months'];
		else [shown, zoom] = [shown.set({ month: key, day: 1 }), 'days'];
	}
	const heading = 'flex h-11 items-center gap-1 rounded-control px-3 text-touch font-semibold active:bg-control-hover';
	const step = 'grid size-11 place-items-center rounded-control active:bg-control-hover';
</script>

<PhoneTop {title} {onback} />
<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
	{#if any}
		<button type="button" class="flex min-h-12 w-full items-center gap-3 border-b border-divider px-4 text-left text-touch active:bg-control-hover" onclick={() => onpick('')}>
			<span class="flex-1">{none}</span>{#if !value}<Check size={20} aria-hidden="true" />{/if}
		</button>
	{/if}
	{#each [['Today', todayIso], ['Yesterday', yesterday]] as [label, iso] (label)}
		<button type="button" class="flex min-h-12 w-full items-center gap-3 border-b border-divider px-4 text-left text-touch active:bg-control-hover" onclick={() => onpick(iso!)}>
			<span class="flex-1">{label}</span><span class="num text-body text-text-muted">{formatDate(iso!)}</span>
			{#if value === iso}<Check size={20} aria-hidden="true" />{/if}
		</button>
	{/each}
	{#if zoom !== 'days'}
		{@const span = zoom === 'years' ? `${YEARS} years` : 'year'}
		<div class="px-4 pt-1">
			<div class="-mx-2 flex items-center justify-between">
				<button type="button" aria-label="Previous {span}" class={step} onclick={() => move(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
				{#if zoom === 'months'}<button type="button" class="num {heading}" aria-label="{shown.year}, choose a year" onclick={() => ([firstYear, zoom] = [shown.year - 4, 'years'])}>{shown.year}<ChevronDown size={16} class="text-text-muted" aria-hidden="true" /></button>
				{:else}<span class="num text-touch font-semibold">{firstYear} to {firstYear + YEARS - 1}</span>{/if}
				<button type="button" aria-label="Next {span}" class={step} onclick={() => move(1)}><ChevronRight size={20} aria-hidden="true" /></button>
			</div>
			<!-- As tall as the days, so nothing under it moves. -->
			<div class="grid grid-cols-3 grid-rows-4" style="height:calc(1.75rem + 6 * 2.875rem)" role="group" aria-label={zoom === 'years' ? 'Years' : 'Months'}>
				{#each cells as c (c.key)}
					<button type="button" aria-label={c.said} aria-pressed={c.on} class="num grid place-items-center rounded-control text-touch {c.on ? 'bg-primary font-semibold text-primary-foreground' : c.now ? 'font-semibold ring-1 ring-border-strong ring-inset active:bg-control-hover' : 'active:bg-control-hover'}" onclick={() => zoomIn(c.key)}>{c.label}</button>
				{/each}
			</div>
		</div>
	{:else}
	<!-- Given a date, the calendar goes to its month: it has the date only while that month shows. -->
	<Calendar.Root type="single" value={value && at.year === shown.year && at.month === shown.month ? at : undefined} bind:placeholder={() => shown, (v) => v && (shown = v as CalendarDate)} onValueChange={(v) => onpick((v as CalendarDate | undefined)?.toString() ?? value)} locale="en-GB" weekdayFormat="short" fixedWeeks class="px-4 pt-1">
		{#snippet children({ months, weekdays })}
			<Calendar.Header class="-mx-2 flex items-center justify-between">
				<Calendar.PrevButton aria-label="Previous month" class={step}><ChevronLeft size={20} /></Calendar.PrevButton>
				<button type="button" class={heading} aria-label="{monthName(shown.toString().slice(0, 7))} {shown.year}, choose a month or a year" onclick={() => (zoom = 'months')}>{monthName(shown.toString().slice(0, 7))} {shown.year}<ChevronDown size={16} class="text-text-muted" aria-hidden="true" /></button>
				<Calendar.NextButton aria-label="Next month" class={step}><ChevronRight size={20} /></Calendar.NextButton>
			</Calendar.Header>
			{#each months as month (month.value.toString())}
				<Calendar.Grid class="w-full table-fixed border-collapse select-none">
					<Calendar.GridHead>
						<Calendar.GridRow>
							{#each weekdays as d (d)}<Calendar.HeadCell class="h-7 text-center text-caption font-normal text-text-muted">{d}</Calendar.HeadCell>{/each}
						</Calendar.GridRow>
					</Calendar.GridHead>
					<Calendar.GridBody>
						{#each month.weeks as week, wi (wi)}
							<Calendar.GridRow>
								{#each week as date (date.toString())}
									<Calendar.Cell {date} month={month.value} class="p-0">
										<Calendar.Day
											class="num grid h-11.5 w-full place-items-center rounded-control text-touch active:bg-control-hover data-[outside-month]:text-text-muted data-[selected]:bg-primary data-[selected]:font-semibold data-[selected]:text-primary-foreground data-[today]:font-semibold data-[today]:ring-1 data-[today]:ring-border-strong data-[today]:ring-inset"
										/>
									</Calendar.Cell>
								{/each}
							</Calendar.GridRow>
						{/each}
					</Calendar.GridBody>
				</Calendar.Grid>
			{/each}
		{/snippet}
	</Calendar.Root>
	{/if}
</div>
