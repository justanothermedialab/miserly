<!--
	PhoneTxList.svelte: the phone's one list of transactions, wherever they show (the set's rule): grouped
	by day with what was spent, each in two lines. The days off screen aren't laid out
	(content-visibility), and the next page is asked for before the end is reached. A tap opens the row to
	change it; a swipe to the left offers Duplicate and Delete (both are in the form too). Where rows can be
	selected, holding one starts it, and a tap then ticks the row instead of opening it.
-->
<script lang="ts" module>
	export interface PhoneTx {
		readonly id: string;
		readonly date: string;
		/** A transfer has its two arrows before the name. */
		readonly transfer?: boolean;
		readonly name: string;
		readonly detail: string;
		/** The detail needs something done (Uncategorized). */
		readonly warn?: boolean;
		readonly amount: string;
		readonly tone?: string;
		readonly aside: string;
		readonly currency: string;
		/** What a swipe offers; without it the row only opens (a closed account, half a transfer). */
		readonly swipe?: { readonly accountId: string; readonly updatedAt: string; readonly duplicate: boolean };
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ArrowLeftRight, Check, Copy, Trash2 } from '@lucide/svelte';
	import { useMoney } from '$lib/format-context';
	import { formatDay } from '$lib/dates';
	import { spokenAmount, spokenBalance } from '$lib/phone';
	import { actOnRow, phoneEdit } from '$lib/phone-edit.svelte';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { rowActOf } from '$lib/phone-rows';
	import { phoneSelect } from '$lib/phone-select.svelte';

	let {
		rows,
		todayIso,
		more = false,
		failed = false,
		onmore,
		account,
		landed,
		filter,
		end,
		under,
		partial = false,
		selects = false,
		flat = false
	}: {
		rows: PhoneTx[];
		todayIso: string;
		/** Older rows still to come; `onmore` asks for them. */
		more?: boolean;
		failed?: boolean;
		onmore?: () => void;
		/** One account's list: the days count what was spent from it. */
		account?: string;
		/** The row a link or a save landed on, tinted. */
		landed?: string | null;
		/** The rows are only some of them: said above the list, and the days keep no total. */
		filter?: { label?: string; clear: () => void };
		/** What closes the list once every row is here (the starting balance). */
		end?: Snippet;
		/** Something to do about a row, under it (To categorize). */
		under?: Snippet<[PhoneTx]>;
		/** Only some of the days' rows (a search), so the days keep no total. */
		partial?: boolean;
		/** Rows here can be selected: hold one. */
		selects?: boolean;
		/** Not by date (largest first): no days, and each row says its own. */
		flat?: boolean;
	} = $props();
	const picking = $derived(selects && phoneSelect.on);
	const m = useMoney();

	const days = $derived.by(() => {
		if (flat) return [{ date: '', rows }];
		const out = new Map<string, PhoneTx[]>();
		for (const r of rows) {
			const day = out.get(r.date);
			if (day) day.push(r);
			else out.set(r.date, [r]);
		}
		return [...out].map(([date, of]) => ({ date, rows: of }));
	});

	// Each day's spending and a joint row's own part come from the server: the reports' rule, at the
	// share of that day. Asked again when the rows change (a page more, a save).
	let spent = $state.raw<{ days: Record<string, number>; parts: Record<string, number> }>({ days: {}, parts: {} });
	$effect(() => {
		const past = rows.filter((r) => r.date <= todayIso).map((r) => r.date);
		if (past.length === 0 || filter || partial) return;
		const range = past.reduce((a, d) => ({ from: d < a.from ? d : a.from, to: d > a.to ? d : a.to }), { from: past[0]!, to: past[0]! });
		const stop = new AbortController();
		fetch(`/transactions/spent?${new URLSearchParams({ ...range, ...(account ? { account } : {}) })}`, { signal: stop.signal })
			.then((r) => (r.ok ? r.json() : null))
			.then((d) => d && (spent = d))
			.catch(() => {}); // A heading without its total, never a wrong one.
		return () => stop.abort();
	});

	// ── swiping: one row at a time stands open; a scroll, or a tap anywhere else, closes it ──
	const KEY = 88;
	let swiped = $state<{ id: string; by: number; moving: boolean } | null>(null);
	let from: { id: string; x: number; y: number; was: number; keys: number } | null = null;
	/** The tap that ends a drag, or closes an open row, opens nothing. */
	let used = false;
	const keysOf = (r: PhoneTx) => (r.swipe ? (r.swipe.duplicate ? 2 : 1) : 0);
	// Held half a second without moving: the row is selected. The phone's own menu for a held link or text is off (below).
	let hold: ReturnType<typeof setTimeout> | undefined;
	const unhold = () => clearTimeout(hold);
	function down(e: PointerEvent, r: PhoneTx) {
		used = swiped !== null;
		if (picking) return;
		unhold();
		if (selects && e.button === 0 && !swiped)
			hold = setTimeout(() => {
				[from, used] = [null, true];
				navigator.vibrate?.(15);
				phoneSelect.start(r.id);
			}, 500);
		if (swiped && swiped.id !== r.id) swiped = null;
		from = e.button === 0 ? { id: r.id, x: e.clientX, y: e.clientY, was: swiped?.by ?? 0, keys: keysOf(r) } : null;
	}
	function move(e: PointerEvent) {
		if (!from) return;
		const [dx, dy] = [from.x - e.clientX, Math.abs(e.clientY - from.y)];
		if (Math.abs(dx) > 8 || dy > 8) unhold();
		if (!swiped?.moving) {
			if (dy > 10 && dy > Math.abs(dx)) return void (from = null);
			if (Math.abs(dx) < 10) return;
			if (from.keys === 0) return void ([from, used] = [null, true]); // Nothing to offer, and no tap either.
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
			used = true;
		}
		swiped = { id: from.id, by: Math.max(0, Math.min(from.keys * KEY, from.was + dx)), moving: true };
	}
	function up(cancelled = false) {
		unhold();
		if (swiped && from) {
			const open = !cancelled && swiped.moving && (from.was > 0 ? swiped.by > from.keys * KEY - 30 : swiped.by > 40);
			swiped = open ? { id: from.id, by: from.keys * KEY, moving: false } : null;
		}
		from = null;
	}
	$effect(() => {
		if (!swiped || swiped.moving) return;
		const close = (e: Event) => {
			if (e.type === 'scroll' || !(e.target as Element).closest?.('[data-phone-list] li')) swiped = null;
		};
		const pane = document.getElementById('app-content');
		pane?.addEventListener('scroll', close);
		document.addEventListener('pointerdown', close);
		return () => {
			pane?.removeEventListener('scroll', close);
			document.removeEventListener('pointerdown', close);
		};
	});
	let busy = false;
	async function act(kind: 'duplicate' | 'remove', r: PhoneTx) {
		if (busy) return;
		busy = true;
		await actOnRow(kind, rowActOf(r)!);
		swiped = null;
		busy = false;
	}
	/** The whole row in one breath: "Zepto, Groceries, ₹2,222.00 out, HDFC Salary, Yesterday". */
	const said = (r: PhoneTx): string =>
		[r.transfer ? `Transfer ${r.name}` : r.name, r.detail, spokenAmount(r.amount), account ? spokenBalance(r.aside) : r.aside, formatDay(r.date, todayIso)].filter(Boolean).join(', ');

	let sentinel = $state<HTMLElement | null>(null);
	$effect(() => {
		if (!sentinel || !more || failed) return;
		void rows.length; // Still in reach after a short page: ask again.
		const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && onmore?.(), { root: document.getElementById('app-content'), rootMargin: '1200px' });
		io.observe(sentinel);
		return () => io.disconnect();
	});
</script>

<div class="-mx-4" data-phone-list>
	{#if filter?.label}
		<div class="flex min-h-14 items-center gap-3 border-b border-divider pr-2 pl-4 text-touch">
			<span class="min-w-0 flex-1 truncate">{filter.label}</span>
			<button type="button" class="h-11 flex-none rounded-control px-2 font-semibold active:bg-control-hover" onclick={filter.clear}>Clear</button>
		</div>
		{#if rows.length === 0 && !more}<p class="px-4 py-3 text-body text-text-muted">No transactions match.</p>{/if}
	{/if}
	{#each days as d (d.date)}
		<section style="content-visibility:auto;contain-intrinsic-size:auto {d.rows.length * (under ? 110 : 56) + 32}px">
			{#if !flat}<h2 class="sticky top-0 z-10 flex justify-between bg-background px-4 pt-3 pb-1 text-caption font-semibold text-text-muted">
				<span>{d.date > todayIso ? `Upcoming: ${formatDay(d.date, todayIso)}` : formatDay(d.date, todayIso)}</span>
				{#if !filter && !partial && spent.days[d.date]}{@const day = spent.days[d.date]!}<span class="num font-normal">{day > 0 ? 'Spent' : 'Refunded'} {m.money(Math.abs(day))}</span>{/if}
			</h2>{/if}
			<ul>
				{#each d.rows as r (r.id)}
					<li data-txrow={r.id} class="border-b border-divider {(landed ?? phoneNotice.rowId) === r.id || phoneNotice.rowIds.has(r.id) || (picking && phoneSelect.ids.has(r.id)) ? 'bg-brand-weak' : ''}">
						<div class="flex overflow-hidden">
						<button
							type="button"
							data-row={r.id}
							aria-label={said(r)}
							role={picking ? 'checkbox' : undefined}
							aria-checked={picking ? phoneSelect.ids.has(r.id) : undefined}
							oncontextmenu={(e) => selects && e.preventDefault()}
							class="flex min-h-13.75 flex-none touch-pan-y items-center gap-3 px-4 py-1.5 text-left select-none [-webkit-touch-callout:none] {swiped?.id === r.id ? '' : 'active:bg-control-hover'} {phoneEdit.opening === r.id ? 'bg-control-hover' : ''} {swiped?.moving ? '' : 'transition-[width] motion-fast ease-decelerate'}"
							style="width:{swiped?.id === r.id ? `calc(100% - ${swiped.by}px)` : '100%'}"
							onpointerdown={(e) => down(e, r)}
							onpointermove={move}
							onpointerup={() => up()}
							onpointercancel={() => up(true)}
							onclick={(e) => {
								if (picking && !used) phoneSelect.toggle(r.id);
								else if (!picking && (!used || e.detail === 0)) void phoneEdit.open(r.id);
							}}
						>
						{#if picking}{@const on = phoneSelect.ids.has(r.id)}<span class="mx-0.5 grid size-5 flex-none place-items-center rounded-control border {on ? 'border-transparent bg-primary text-primary-foreground' : 'border-text-muted'}" aria-hidden="true">{#if on}<Check size={14} strokeWidth={2.5} />{/if}</span>{/if}
						<span class="min-w-0 flex-1">
							<span class="flex items-center gap-1 text-touch">
								{#if r.transfer}<ArrowLeftRight size={16} class="flex-none text-text-muted" aria-hidden="true" />{/if}
								<span class="min-w-0 truncate">{r.name}</span>
							</span>
							<span class="block truncate text-body {r.warn ? 'text-warn' : 'text-text-muted'}"
								>{#if flat}{formatDay(r.date, todayIso)}{r.detail ? ', ' : ''}{/if}{r.detail}{#if spent.parts[r.id] !== undefined}, your share {m.money(spent.parts[r.id]!, { currency: r.currency })}{/if}</span
							>
						</span>
						<span class="max-w-[50%] flex-none text-right">
							<span class="num block text-touch {r.tone ?? ''}">{r.amount}</span>
							<span class="num block truncate text-body text-text-muted">{r.aside}</span>
						</span>
						</button>
						{#if swiped?.id === r.id && r.swipe}
							<!-- Out of the reading order: the form a tap opens has both. -->
							<div class="flex flex-none text-caption font-semibold" aria-hidden="true" data-swipe>
								{#if r.swipe.duplicate}<button type="button" tabindex="-1" class="flex w-22 flex-none flex-col items-center justify-center gap-0.5 bg-control-hover active:opacity-70" onclick={() => void act('duplicate', r)}><Copy size={20} />Duplicate</button>{/if}
								<button type="button" tabindex="-1" class="flex w-22 flex-none flex-col items-center justify-center gap-0.5 bg-neg text-background active:opacity-70" onclick={() => void act('remove', r)}><Trash2 size={20} />Delete</button>
							</div>
						{/if}
						</div>
						{@render under?.(r)}
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	{#if failed}
		<p class="px-4 py-3 text-body text-text-muted">The older rows didn't load. Reload the page to try again.</p>
	{:else if more}
		<div bind:this={sentinel} data-more class="h-14" aria-hidden="true"></div>
	{:else}
		{@render end?.()}
	{/if}
</div>
