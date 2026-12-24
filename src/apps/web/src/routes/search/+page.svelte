<!--
	Search on a phone (the set): the box at the bottom, on the keyboard, and above it what to go to
	(accounts, payees, categories, pages, actions) and the transactions that match. What is typed stays in
	the address, so Back from a result finds the search as it was. The window searches in its title bar.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { ArrowLeftRight, Search, X } from '@lucide/svelte';
	import { afterNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import ColourIcon from '$lib/components/ColourIcon.svelte';
	import PhoneTxList from '$lib/components/phone/PhoneTxList.svelte';
	import { useMoney } from '$lib/format-context';
	import { keyboardEdge } from '$lib/keyboard-edge.svelte';
	import { bestMatches } from '$lib/match';
	import { MODULE_PROFILES, sectionLabel } from '$lib/modules';
	import { phoneTitle } from '$lib/phone';
	import { usePhone } from '$lib/phone-context.svelte';
	import { feedRow, type FeedRow } from '$lib/phone-rows';
	import { COMMANDS, PAGES, itemMatches, moreItems } from '$lib/search-items';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const m = useMoney();
	const phone = usePhone();
	const edge = keyboardEdge(() => true);
	const PAGE = 50;

	let typed = $state(page.url.searchParams.get('q') ?? '');
	let input = $state<HTMLInputElement | null>(null);
	let signOutForm = $state<HTMLFormElement | null>(null);
	const q = $derived(typed.trim());

	// Back from a result: SvelteKit opens the page at its first address, before anything was typed, so
	// what was typed comes from the history entry.
	afterNavigate(() => {
		const before = page.state.search;
		if (before && !typed) typed = before;
		else if (!typed) input?.focus();
	});
	onMount(() => {
		if (!phone.current) void goto(q ? `/transactions?q=${encodeURIComponent(q)}` : '/transactions', { replaceState: true });
	});

	// ── transactions: asked for a moment after the last key ───────────────────────
	let found = $state.raw<{ q: string; rows: FeedRow[]; next: string | null } | null>(null);
	let failed = $state(false);
	let busy = false;
	const ask = async (after: string | null, signal?: AbortSignal, limit = 0) => {
		const params = new URLSearchParams({ q, limit: String(Math.max(PAGE, limit)), ...(after ? { after } : {}) });
		const res = await fetch(`/transactions/rows?${params}`, { signal });
		if (!res.ok) throw new Error(String(res.status));
		return (await res.json()) as { rows: FeedRow[]; next: string | null };
	};
	$effect(() => {
		const what = q;
		void data; // A row changed from here, or the page came back: ask again.
		const limit = untrack(() => (found?.q === what ? found.rows.length : 0));
		failed = false;
		if (!what) {
			found = null;
			return;
		}
		const stop = new AbortController();
		const timer = setTimeout(async () => {
			replaceState(`/search?q=${encodeURIComponent(what)}`, { ...page.state, search: what });
			try {
				found = { q: what, ...(await ask(null, stop.signal, limit)) };
			} catch {
				if (!stop.signal.aborted) failed = true;
			}
		}, 200);
		return () => {
			clearTimeout(timer);
			stop.abort();
		};
	});
	async function more() {
		const from = found;
		if (busy || !from?.next) return;
		busy = true;
		try {
			const r = await ask(from.next);
			if (found === from) found = { q: from.q, rows: [...from.rows, ...r.rows], next: r.next };
		} catch {
			failed = true;
		} finally {
			busy = false;
		}
	}
	/** The last answer stays while the next is on its way, so the list doesn't blink at each key. */
	const rows = $derived(q && found ? found.rows.map(shownRow) : []);
	/** When the note is what matched, the row says it: nothing else in it has what was typed. */
	function shownRow(r: FeedRow) {
		const row = feedRow(m, r);
		const low = (found?.q ?? '').toLowerCase();
		if (!r.notes?.toLowerCase().includes(low) || [row.name, row.detail, row.aside, row.amount].some((s) => s.toLowerCase().includes(low))) return row;
		return { ...row, detail: `${row.detail}, “${r.notes}”` };
	}
	// Before anything is typed: the payees paid and the accounts used most lately.
	let lately = $state.raw<{ recent: string[]; lately: string[] }>({ recent: [], lately: [] });
	onMount(() => {
		if (phone.current) void fetch('/capture/lists').then((r) => (r.ok ? r.json() : null)).then((d) => d && (lately = d)).catch(() => {});
	});
	const start = $derived.by((): { heading: string; hits: Hit[] }[] => [
		{ heading: 'Recent payees', hits: lately.recent.slice(0, 5).map((p) => ({ id: `r-${p}`, label: p, note: '', href: `/transactions?${new URLSearchParams({ payee: p })}`, icon: 'payees' })) },
		{ heading: 'Accounts used lately', hits: lately.lately.flatMap((id) => data.quickAdd?.accounts.find((a) => a.id === id) ?? []).slice(0, 3).map((a) => ({ id: `l-${a.id}`, label: a.listLabel ?? a.label, note: sectionLabel(a.type), href: `/accounts/${a.id}`, icon: a.type })) }
	].filter((g) => g.hits.length > 0));

	// ── what to go to ────────────────────────────────────────────────────────────
	interface Hit { id: string; label: string; note: string; href?: string; run?: () => void; icon?: string; glyph?: typeof Search }
	const ORDER = new Map(MODULE_PROFILES.map((p, i) => [p.type, i]));
	const MORE = moreItems(() => signOutForm?.requestSubmit());
	const hits = $derived.by((): Hit[] => {
		const lists = data.quickAdd;
		if (!q || !lists) return [];
		const low = q.toLowerCase();
		const types = [...new Set(lists.accounts.map((a) => a.type))].sort((x, y) => (ORDER.get(x) ?? 99) - (ORDER.get(y) ?? 99));
		return [
			...bestMatches(lists.accounts, (a) => a.label, q).slice(0, 5).map((a) => ({ id: `a-${a.id}`, label: a.listLabel ?? a.label, note: sectionLabel(a.type), href: `/accounts/${a.id}`, icon: a.type })),
			...bestMatches(lists.payees, (p) => p.displayName, q).slice(0, 3).map((p) => ({ id: `y-${p.id}`, label: p.displayName, note: 'Payee', href: `/transactions?${new URLSearchParams({ payee: p.displayName })}`, icon: 'payees' })),
			...bestMatches(lists.categoryGroups.flatMap((g) => g.categories), (c) => c.name, q).slice(0, 3).map((c) => ({ id: `c-${c.id}`, label: c.name, note: 'Category', href: `/transactions?${new URLSearchParams({ category: c.id })}`, icon: 'categories' })),
			...bestMatches(types, sectionLabel, q).slice(0, 2).map((t) => ({ id: `s-${t}`, label: sectionLabel(t), note: 'Section', href: `/sections/${t}`, icon: t })),
			// Three letters before a page or an action: "a" would list nearly all of them.
			...(low.length < 3 ? [] : [...PAGES, ...COMMANDS, ...MORE].filter((i) => itemMatches(i, low)).slice(0, 4)).map((i) => ({ id: i.id, label: phoneTitle(i.label), note: i.href && i.group === 'Go to' ? 'Page' : '', href: i.href, run: i.run, icon: i.icon, glyph: i.glyph }))
		];
	});
	const nothing = $derived(q !== '' && hits.length === 0 && !failed && found?.q === q && rows.length === 0);
	/** Few results stand by the thumb and many start at the top, so the first ones wait for the count
	 *  (2 seconds at most) rather than leap from one to the other under a finger. */
	let patient = $state(true);
	const counting = $derived(q !== '' && found === null && !failed && patient);
	$effect(() => {
		if (q === '' || found !== null) return void (patient = true);
		const t = setTimeout(() => (patient = false), 2000);
		return () => clearTimeout(t);
	});
	const heading = 'flex min-h-11 items-center px-4 pt-4 pb-1 text-caption font-semibold text-text-muted';
	const row = 'flex min-h-12 w-full items-center gap-3 border-b border-divider px-4 text-left text-touch active:bg-control-hover';
</script>

{#snippet inside(h: Hit)}
	{#if h.icon}<ColourIcon name={h.icon} size={24} />{:else}{@const Glyph = h.glyph ?? ArrowLeftRight}<span class="grid size-6 flex-none place-items-center"><Glyph size={20} aria-hidden="true" /></span>{/if}
	<span class="min-w-0 flex-1 truncate">{h.label}</span>
	{#if h.note}<span class="flex-none text-body text-text-muted">{h.note}</span>{/if}
{/snippet}

<h1 class="sr-only">Search</h1>
{#if phone.current}
	<!-- Few results sit just above the box, by the thumb; a list of transactions starts at the top. -->
	<div class="-mx-4 -mt-4 flex min-h-[calc(100dvh_-_7.5rem_-_var(--caption-h))] flex-col pb-9 {counting ? 'invisible' : ''} {rows.length > 0 ? '' : 'justify-end'}" data-phone-search>
		{#if hits.length > 0}
			<h2 class={heading}>Go to</h2>
			{#each hits as h (h.id)}
				{#if h.href}<a href={h.href} class={row}>{@render inside(h)}</a>{:else}<button type="button" class={row} onclick={h.run}>{@render inside(h)}</button>{/if}
			{/each}
		{/if}
		{#if rows.length > 0}
			<h2 class={heading}>{found?.next ? 'Transactions' : `${m.count(rows.length)} ${rows.length === 1 ? 'transaction' : 'transactions'}`}</h2>
			<div class="px-4"><PhoneTxList {rows} todayIso={data.todayIso} more={!!found?.next} failed={failed} onmore={() => void more()} partial /></div>
		{:else if failed}
			<p class="px-4 py-3 text-body text-text-muted" role="status">Can't reach Miserly, so transactions weren't searched. Type again to retry.</p>
		{:else if nothing}
			<p class="px-4 py-3 text-touch text-text-muted" role="status">Nothing matches “{q}”.</p>
		{:else if !q && start.length > 0}
			{#each start as g (g.heading)}
				<h2 class={heading}>{g.heading}</h2>
				{#each g.hits as h (h.id)}<a href={h.href} class={row}>{@render inside(h)}</a>{/each}
			{/each}
		{:else if !q}
			<p class="px-4 py-3 text-body text-text-muted">Finds transactions by payee, category, account, note or amount, and goes to accounts, payees, categories and pages.</p>
		{/if}
	</div>
	<form class="fixed inset-x-0 z-20 border-t border-divider bg-ground px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" style="bottom:{edge.bottom}px" onsubmit={(e) => { e.preventDefault(); input?.blur(); }}>
		<label class="flex h-11 items-center gap-2 rounded-control border border-border border-b-text-muted bg-surface pl-3 text-text-muted focus-within:border-b-2 focus-within:border-b-brand">
			<Search size={20} class="flex-none" aria-hidden="true" />
			<input bind:this={input} bind:value={typed} type="text" aria-label="Search" placeholder="Search or jump to…" autocomplete="off" enterkeyhint="search" class="h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-text-muted" />
			{#if typed}<button type="button" aria-label="Clear" class="grid size-11 flex-none place-items-center" onclick={() => { typed = ''; input?.focus(); }}><X size={20} aria-hidden="true" /></button>{/if}
		</label>
	</form>
	<form bind:this={signOutForm} method="POST" action="/signout" hidden></form>
{/if}
