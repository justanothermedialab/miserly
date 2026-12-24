<!--
  QuickAdd.svelte — the LAUNCHER shell (kept intentionally tiny + dependency-free).
  ============================================================================
  The heavy quick-add surface (the Add transaction dialog, laid out like a register row, and its
  pickers) lives in QuickAddBody.svelte and is DYNAMICALLY IMPORTED on the first activation, so
  it doesn't ship in every authenticated page's first-load / hydration bundle (the old command
  palette there dominated the per-page floor and delayed interactivity).

  This launcher owns only: the global keyboard shortcut (<svelte:window>), the
  TopBar window events (miserly:quickadd / miserly:transfer), and a monotonic
  `request` it hands the body. Once activated, the body stays mounted (so the
  dialog opens instantly thereafter); before that, none of its code is on the page's
  synchronous path.
-->
<script lang="ts">
	import { globalAccelerator, trackAltKey } from '$lib/shortcuts';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { openAddAccount } from '$lib/add-account';
	import { usePhone } from '$lib/phone-context.svelte';
	import type { AddDraft } from '$lib/add-draft';
	import type { EditRow } from '$lib/phone-edit';
	import { phoneEdit } from '$lib/phone-edit.svelte';
	interface Account { id: string; name: string; label: string; type: string; currency: string }
	interface Group { id: string; name: string; kind: string; categories: { id: string; name: string }[] }
	interface Payee { id: string; displayName: string; nameNormalized: string; rememberedCategoryId: string | null }

	let {
		accounts,
		categoryGroups,
		payees,
		transferCategories
	}: { accounts: Account[]; categoryGroups: Group[]; payees: Payee[]; transferCategories: Record<string, string> } = $props();

	// Once the user first activates quick-add, mount (and thereby fetch) the body.
	let mounted = $state(false);
	// A fresh object per fire (monotonic seq) so the body's reacting $effect re-runs
	// even for a repeated same-kind activation.
	type QuickAddRequest = { kind: 'transaction' | 'transfer' | 'edit' | 'close'; seq: number; row?: EditRow };
	let request = $state<QuickAddRequest | null>(null);
	let seq = 0;
	function fire(kind: QuickAddRequest['kind']): void {
		mounted = true;
		carried = null;
		request = { kind, seq: ++seq };
	}
	// The desktop window dragged across the phone layout's width swaps one form for the other: an open one
	// goes on in the other as it was typed, and a closed one stays closed (the old request would open it).
	let form = $state<{ typed(): AddDraft | null } | null>(null);
	let carried = $state.raw<AddDraft | null>(null);
	const phone = usePhone();
	let wasPhone = untrack(() => phone.current);
	$effect.pre(() => {
		if (phone.current === wasPhone) return;
		wasPhone = phone.current;
		untrack(() => {
			carried = form?.typed() ?? null;
			request = carried ? { kind: 'transaction', seq: ++seq } : null;
		});
	});
	// A transaction tapped on a phone opens in the same form (phone-edit.svelte.ts).
	$effect(() => {
		const row = phoneEdit.row;
		if (!row) return;
		untrack(() => {
			mounted = true;
			request = { kind: 'edit', seq: ++seq, row };
		});
	});
	// `?add=transaction` on any page opens the form, for a phone's Home screen shortcut (the manifest). The
	// address loses it first, so neither a reload nor Back opens the form again (AddAccount has `?add=1`).
	$effect(() => {
		if (page.url.searchParams.get('add') !== 'transaction') return;
		const url = new URL(page.url);
		url.searchParams.delete('add');
		void goto(url.pathname + url.search, { replaceState: true, keepFocus: true, noScroll: true }).then(() => (accounts.length > 0 ? fire('transaction') : openAddAccount()));
	});
	/** Ctrl K: the title bar's search field (chrome B), typed into in place. */
	function focusSearch(): void {
		const field = document.getElementById('app-search') as HTMLInputElement | null;
		field?.focus();
		field?.select();
	}

	/** Another app dialog (a confirm, the member form...) is open: it keeps the keyboard, so
	 *  the global shortcuts must not stack Quick Add or the palette on top of it (hunt H-modal-A).
	 *  Quick Add's own dialogs hold its capture form or the command list. */
	function foreignDialogOpen(): boolean {
		// An open menu or list holds the keyboard too (Windows doesn't run accelerators while a
		// menu is open); otherwise the palette opened under a still-open account menu.
		if (document.querySelector('[data-slot=dropdown-menu-content], [data-slot=select-content]')) return true;
		return [...document.querySelectorAll('[data-slot=dialog-content][data-state=open], [role=alertdialog]')].some(
			(d) => !d.querySelector('[data-command-root], form[action^="/capture"]')
		);
	}

	function onGlobalKeydown(e: KeyboardEvent): void {
		// N, Ctrl+N, Ctrl+F, Ctrl+Z (Q17): $lib/shortcuts.
		if (globalAccelerator(e, { quickAdd: () => fire('transaction'), palette: focusSearch, blocked: foreignDialogOpen })) return;
		const mod = e.metaKey || e.ctrlKey;
		if (mod && (e.key === 'N' || e.key === 'n' || e.key === 'k' || e.key === 'K') && foreignDialogOpen()) return;
		if (mod && e.shiftKey && (e.key === 'N' || e.key === 'n')) {
			e.preventDefault();
			fire('transaction');
		} else if (mod && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
			e.preventDefault();
			focusSearch();
		} else if (e.key === 'Escape' && mounted && !e.defaultPrevented) {
			// A Bits layer (select list, calendar, dialog) that handled this Escape has already
			// called preventDefault; closing everything here would also shut Quick Add.
			fire('close');
		}
	}

	// Access-key letters show while Alt is held (Windows convention).
	$effect(() => trackAltKey());

	// The persistent chrome (TopBar) hosts the "+ Add" button and the Ctrl-K search;
	// they reach this globally-mounted surface via window events (the FAB is gone).
	$effect(() => {
		const openQA = () => fire('transaction');
		const openTr = () => fire('transfer');
		window.addEventListener('miserly:quickadd', openQA);
		window.addEventListener('miserly:transfer', openTr);
		return () => {
			window.removeEventListener('miserly:quickadd', openQA);
			window.removeEventListener('miserly:transfer', openTr);
		};
	});

	// Memoized dynamic import: fetch the body chunk once, on first activation.
	let _body: Promise<typeof import('./QuickAddBody.svelte')> | undefined;
	const body = () => (_body ??= import('./QuickAddBody.svelte'));
	// A phone has its own (keys, pages, Undo), fetched ahead: the first tap on Add shouldn't wait for Wi-Fi.
	let _phoneBody: Promise<typeof import('./phone/PhoneAdd.svelte')> | undefined;
	const phoneBody = () => (_phoneBody ??= import('./phone/PhoneAdd.svelte'));
	$effect(() => {
		if (!phone.current) return;
		const t = setTimeout(() => void phoneBody().catch(() => (_phoneBody = undefined)), 1000);
		return () => clearTimeout(t);
	});
</script>

<svelte:window onkeydown={onGlobalKeydown} />

{#if phone.current && phoneEdit.mark}
	{#await import('./phone/PhoneMark.svelte') then { default: Mark }}<Mark />{/await}
{/if}
{#if mounted && phone.current}
	{#await phoneBody() then { default: Body }}
		<Body bind:this={form} {accounts} {categoryGroups} {payees} {transferCategories} {request} {carried} />
	{/await}
{:else if mounted}
	{#await body() then { default: Body }}
		<Body bind:this={form} {accounts} {categoryGroups} {payees} {transferCategories} {carried} request={request && request.kind !== 'edit' ? { kind: request.kind, seq: request.seq } : null} />
	{/await}
{/if}
