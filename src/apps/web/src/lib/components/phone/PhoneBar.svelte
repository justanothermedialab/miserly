<!--
	PhoneBar.svelte: the phone's title bar, 52 px. On the four main pages: the menu, the diamond, the
	page's name, and Search at the far end; on any other page Back stands first. Always
	in this order at the right: Filter, Search, the dots. While rows are being selected the bar is theirs.
	Shown under 600 px only (app.css, `phone:`). In a narrow desktop window Windows' buttons have a strip above it
	(--caption-h), and the window is dragged by both.
-->
<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { ArrowLeft, ListFilter, Menu, Search, X } from '@lucide/svelte';
	import Logomark from '$lib/components/Logomark.svelte';
	import PhoneDots, { type DotItem } from './PhoneDots.svelte';
	import PhoneMenu from './PhoneMenu.svelte';
	import { askPage, type PageAct } from '$lib/phone-page';
	import { phoneReach } from '$lib/phone-reach.svelte';
	import { phoneSelect } from '$lib/phone-select.svelte';
	import { trailFor } from '$lib/page-title';
	import { phoneBack, phonePlace, phoneTitle, type BackTo } from '$lib/phone';

	type Crumbs = { crumb?: string; crumbSection?: { label: string; href: string } };
	/** A page drawn over its own address (a report's table, one category in it): its name and its way back. */
	type Own = { title: string; back: BackTo };
	type User = { id: string; username: string; displayName?: string | null } | null;
	const trail = $derived(
		page.error
			? { name: page.status === 404 ? 'Not found' : 'Error', parent: { label: 'Dashboard', href: '/' } }
			: trailFor(page.url.pathname, (page.data as Crumbs).crumb, (page.data as Crumbs).crumbSection)
	);
	const user = $derived((page.data as { user?: User }).user ?? null);
	const group = $derived((page.data as { circleName?: string | null }).circleName ?? null);
	const own = $derived(page.error ? undefined : (page.data as { phoneBar?: Own }).phoneBar);
	/** The page asked for, while Miserly can't be reached: the bar has its name already. */
	const missed = $derived(navigating.to && phoneReach.held.some((h) => h.path === navigating.to!.url.pathname) ? phoneTitle(trailFor(navigating.to.url.pathname).name) : null);
	const title = $derived(missed ?? own?.title ?? phoneTitle(trail.name));

	// Settings, Categories and Payees open over any page, so their Back is the page they were opened from.
	let here: BackTo | null = null;
	let from = $state.raw<BackTo | null>(null);
	/** The page at each place in the history since the app was opened, and the one before this. */
	const been = new Map<number, BackTo>();
	let before = $state.raw<BackTo | null>(null);
	const up = $derived(own?.back ?? phoneBack(page.url.pathname, trail.parent, from));
	/** The arrow does what the phone's Back does: the page you came from, where it was left. Only a page opened
	 *  by its address, or reloaded, has none, and goes to the one above it. */
	const straight = $derived(before !== null && before.href !== page.url.pathname + page.url.search);
	const back = $derived(up && straight ? before : up);
	const place = () => Number((history.state as Record<string, unknown> | null)?.['sveltekit:history'] ?? 0);

	// Back from Search is where you were; after a reload nothing is known of that, so the Dashboard.
	const searching = $derived(page.url.pathname === '/search');
	let came = false;
	afterNavigate((n) => {
		came ||= n.from !== null;
		const was = here;
		here = { label: title, href: page.url.pathname + page.url.search };
		if (was && phonePlace(was.href.split('?')[0]!) !== null) from = was;
		been.set(place(), here);
		before = been.get(place() - 1) ?? null;
	});
	const leaveSearch = () => (came ? history.back() : void goto('/'));
	function goBack(e: MouseEvent) {
		if (!straight || e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		history.back();
	}

	// The dots and Filter: what the page can do, done by the page itself (phone-page.ts).
	type Held = {
		view?: { access: { canWrite: boolean }; rows: unknown[]; account: { status: string } };
		holders?: { userId: string; displayName: string }[];
		isOwner?: boolean;
		earliest?: string | null;
		rows?: unknown[];
		q?: string;
		includeHidden?: boolean;
	};
	const path = $derived(page.url.pathname);
	const held = $derived(page.data as Held);
	const onAccount = $derived(/^\/accounts\/[^/]+$/u.test(path));
	const act = (label: string, icon: DotItem['icon'], what: PageAct): DotItem => ({ label, icon, run: () => askPage(what) });
	const filters = $derived(!page.error && ((path === '/reports' && held.earliest !== null) || path === '/transactions' || (onAccount && (held.view?.rows.length ?? 0) > 0)));
	const dots = $derived.by((): DotItem[] => {
		if (page.error) return [];
		const exports = act('Export to a file', 'export', 'export');
		if (path === '/reports') return held.earliest === null || (own && !page.url.searchParams.has('table')) ? [] : [exports];
		if (path === '/transactions') return [act('Select', 'select', 'select'), exports];
		if (path === '/categories') return [act('Add category', 'add', 'category'), act('Add group', 'add', 'group'), held.includeHidden ? act('Hide hidden', 'hide', 'hidden') : act('Show hidden', 'show', 'hidden')];
		if (path === '/payees') return [act('Add payee', 'add', 'payee'), act('Select, to merge or delete', 'select', 'select')];
		if (!onAccount || !held.view) return [];
		// An account no longer shared with you is only read.
		const mine = held.view.access.canWrite;
		const others = (held.holders ?? []).filter((h) => h.userId !== user?.id);
		return [
			...(held.view.rows.length > 0 ? [...(mine ? [act('Select', 'select', 'select')] : []), exports] : []),
			...(mine ? [act('Edit account', 'edit', 'edit')] : []),
			...(mine && (others.length > 0 || held.isOwner) ? [act(others.length === 0 ? 'Share' : `Shared with ${others.length === 1 ? others[0]!.displayName : others.length}`, 'share', 'share')] : [])
		];
	});

	let menuOpen = $state(false);
	const tap = 'grid size-11 flex-none place-items-center rounded-control active:bg-control-hover';
</script>

<header class="app-titlebar hidden box-content h-13 flex-none items-center gap-1 pt-(--caption-h) pr-2 pl-1 phone:flex" style="background:var(--base)">
	{#if phoneSelect.on}
		<button type="button" aria-label="Stop selecting" onclick={() => phoneSelect.stop()} class={tap}><X size={20} aria-hidden="true" /></button>
		<span class="min-w-0 flex-1 truncate text-body-lg font-semibold" role="status">{phoneSelect.count} selected</span>
		<button type="button" class="h-11 flex-none rounded-control px-2 text-touch active:bg-control-hover" onclick={() => phoneSelect.all?.()}>{phoneSelect.full ? 'Select none' : 'Select all'}</button>
		{#if phoneSelect.dots.length > 0}<PhoneDots items={phoneSelect.dots} />{/if}
	{:else}
	{#if searching}
		<button type="button" aria-label="Back" onclick={leaveSearch} class={tap}><ArrowLeft size={20} aria-hidden="true" /></button>
	{:else if back}
		<a href={back.href} aria-label={`Back to ${back.label}`} onclick={goBack} class={tap}><ArrowLeft size={20} aria-hidden="true" /></a>
	{:else}
		<button type="button" onclick={() => (menuOpen = true)} aria-label="Menu" aria-haspopup="dialog" aria-expanded={menuOpen} class={tap}><Menu size={20} aria-hidden="true" /></button>
		<span class="mr-1.5 flex-none"><Logomark size={20} /></span>
	{/if}
	<span class="min-w-0 flex-1 truncate text-body-lg font-semibold">{title}</span>
	{#if user && !searching}
		{#if filters}<button type="button" aria-label="Filter" onclick={() => askPage('filter')} class={tap}><ListFilter size={20} aria-hidden="true" /></button>{/if}
		<a href="/search" aria-label="Search" class={tap}><Search size={20} aria-hidden="true" /></a>
		{#if dots.length > 0}<PhoneDots items={dots} />{/if}
	{/if}
	{/if}
</header>

{#if user}<PhoneMenu bind:open={menuOpen} {user} {group} />{/if}
