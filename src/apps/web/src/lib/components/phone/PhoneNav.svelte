<!--
	PhoneNav.svelte: the bar at the bottom of the phone: four places with Add in the middle, the
	only Add on a phone. With no account yet it opens Add account, as nothing can be added without one.
	While rows are being selected, what can be done with them stands here instead. A report's table turned
	sideways has the whole screen.
-->
<script lang="ts">
	import { navigating, page } from '$app/state';
	import { Plus } from '@lucide/svelte';
	import ColourIcon from '$lib/components/ColourIcon.svelte';
	import { openAddAccount } from '$lib/add-account';
	import { Button } from '$lib/components/ui/button';
	import { phonePlace, type PhonePlace } from '$lib/phone';
	import { phoneReach } from '$lib/phone-reach.svelte';
	import { phoneSelect } from '$lib/phone-select.svelte';

	/** The page shown, or the one asked for while Miserly can't be reached. */
	const place = $derived(phonePlace(navigating.to && phoneReach.held.some((h) => h.path === navigating.to!.url.pathname) ? navigating.to.url.pathname : page.url.pathname));
	const waiting = $derived((page.data as { inboxCount?: number }).inboxCount ?? 0);
	const hasAccounts = $derived(((page.data as { quickAdd?: { accounts: unknown[] } | null }).quickAdd?.accounts.length ?? 0) > 0);
	const add = () => (hasAccounts ? window.dispatchEvent(new CustomEvent('miserly:quickadd')) : openAddAccount());
	/** The place you are on, tapped again: back to its top. */
	function toTop(e: MouseEvent, href: string) {
		const pane = document.getElementById('app-content');
		if (page.url.pathname + page.url.search !== href || !pane || e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		pane.scrollTo({ top: 0, behavior: pane.scrollTop < 3000 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
	}
	const LEFT: { id: PhonePlace; label: string; href: string }[] = [
		{ id: 'home', label: 'Dashboard', href: '/' },
		{ id: 'accounts', label: 'Accounts', href: '/accounts' }
	];
	const RIGHT: typeof LEFT = [
		{ id: 'transactions', label: 'Transactions', href: '/transactions' },
		{ id: 'reports', label: 'Reports', href: '/reports' }
	];
</script>

{#snippet item(p: (typeof LEFT)[number])}
	{@const on = place === p.id}
	<a
		href={p.href}
		onclick={(e) => toTop(e, p.href)}
		aria-current={on ? 'page' : undefined}
		class="relative flex flex-1 flex-col items-center justify-center gap-0.5 text-caption {on ? 'font-semibold text-foreground' : 'text-text-muted'}"
	>
		{#if on}<span class="absolute top-0 h-0.75 w-8 rounded-b-xs bg-primary" aria-hidden="true"></span>{/if}
		<ColourIcon name={p.id} size={24} />{p.label}
		{#if p.id === 'transactions' && waiting > 0}
			<span class="num absolute top-1.5 left-[calc(50%+6px)] min-w-4 rounded-full bg-primary px-1 text-center text-caption font-semibold text-primary-foreground" aria-hidden="true">{waiting > 99 ? '99+' : waiting}</span>
			<span class="sr-only">, {waiting} to categorize</span>
		{/if}
	</a>
{/snippet}

<!-- Search has its box and the keyboard there instead (the set). -->
{#if phoneSelect.on}
<div role="group" aria-label="With the selected rows" class="hidden min-h-16 flex-none items-center gap-2 border-t border-divider px-4 pb-[env(safe-area-inset-bottom)] phone:flex" style="background:var(--base)">
	{#each phoneSelect.buttons as b (b.label)}
		{@const Icon = b.icon}
		<Button variant="outline" class="h-12 min-w-0 flex-1 {b.danger ? 'text-neg' : ''}" disabled={phoneSelect.busy || phoneSelect.count === 0 || b.disabled} onclick={b.run}><Icon size={20} class="size-5" />{b.label}</Button>
	{/each}
</div>
{:else if page.url.pathname !== '/search'}
<nav aria-label="Main" data-phone-nav data-wide={page.url.pathname === '/reports' && page.url.searchParams.has('table') ? '' : undefined} class="hidden h-16 flex-none border-t border-divider phone:flex" style="background:var(--base)">
	{#each LEFT as p (p.id)}{@render item(p)}{/each}
	<button type="button" onclick={add} aria-label={hasAccounts ? 'Add transaction' : 'Add account'} class="grid flex-1 place-items-center">
		<span class="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground active:opacity-80"><Plus size={24} aria-hidden="true" /></span>
	</button>
	{#each RIGHT as p (p.id)}{@render item(p)}{/each}
</nav>
{/if}
