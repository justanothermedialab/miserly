<!--
	PhoneTxFilter.svelte: Filter for a list of transactions (the set): what kind, payee, category, account
	(on Transactions), dates and order, each a page inside the sheet, and the filters saved on this phone.
	The button says how many rows it would show.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import { X } from '@lucide/svelte';
	import { formatDate } from '$lib/dates';
	import { bestMatches } from '$lib/match';
	import { MODULE_PROFILES, sectionLabel } from '$lib/modules';
	import { useMoney } from '$lib/format-context';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import { NO_FILTER, SORT_NAMES, TYPE_NAMES, filterOn, fromSaved, keepFilters, savedFilters, toSaved, type SavedFilter, type TxFilter } from '$lib/tx-filter';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneFoot from './PhoneFoot.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhonePick, { type PickGroup } from './PhonePick.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let {
		open = $bindable(false),
		value,
		todayIso,
		payees,
		categoryGroups,
		accounts = null,
		count,
		onapply
	}: {
		open?: boolean;
		value: TxFilter;
		todayIso: string;
		payees: readonly { displayName: string }[];
		categoryGroups: readonly { name: string; categories: readonly { id: string; name: string }[] }[];
		/** Every account, on Transactions; one account's own list has no such row. */
		accounts?: readonly { id: string; label: string; listLabel?: string; type: string }[] | null;
		/** How many rows a filter shows; null when it can't be told. */
		count: (f: TxFilter) => Promise<number | null>;
		onapply: (f: TxFilter) => void;
	} = $props();
	const m = useMoney();
	const userId = $derived((page.data as { user?: { id: string } | null }).user?.id ?? '');

	type View = 'form' | 'type' | 'payee' | 'category' | 'account' | 'from' | 'to' | 'sort' | 'name';
	let view = $state<View>('form');
	let f = $state.raw<TxFilter>(NO_FILTER);
	let saved = $state.raw<SavedFilter[]>([]);
	let name = $state('');
	let nameError = $state<string>();
	let sheet = $state<HTMLElement | null>(null);
	let nameInput = $state<HTMLInputElement | null>(null);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			[f, view, saved] = [value, 'form', savedFilters(userId)];
		});
	});

	let n = $state<number | null>(null);
	$effect(() => {
		const now = f;
		if (!open) return;
		let stale = false;
		n = null;
		const t = setTimeout(() => void untrack(() => count(now)).then((c) => !stale && (n = c)).catch(() => {}), 120);
		return () => {
			stale = true;
			clearTimeout(t);
		};
	});
	const wrong = $derived(f.from && f.to && f.from > f.to ? 'The first date is after the last' : undefined);
	const label = $derived(n === null ? 'Show' : n === 0 ? 'Nothing matches' : `Show ${m.count(n)} ${n === 1 ? 'transaction' : 'transactions'}`);

	async function show(v: View) {
		view = v;
		await tick();
		if (v === 'name') nameInput?.focus();
		else sheet?.focus({ preventScroll: true });
	}
	const back = () => (view === 'form' ? void (open = false) : void show('form'));
	function set(change: Partial<TxFilter>) {
		f = { ...f, ...change };
		void show('form');
	}
	function apply(what = f) {
		if (wrong && what === f) return;
		open = false;
		onapply(what);
	}
	function keep() {
		const as = name.trim();
		if (!as) return void (nameError = 'Give it a name');
		saved = [...saved.filter((s) => s.name !== as), toSaved(as, f)];
		keepFilters(userId, saved);
		void show('form');
	}
	function forget(which: string) {
		saved = saved.filter((s) => s.name !== which);
		keepFilters(userId, saved);
	}

	const cats = $derived(categoryGroups.flatMap((g) => g.categories));
	const catName = $derived(cats.find((c) => c.id === f.category)?.name ?? (f.category ? 'A hidden category' : 'Any'));
	const accName = $derived(accounts?.find((a) => a.id === f.account)?.label ?? 'All accounts');
	const any = (label: string, on: boolean) => ({ items: [{ key: '', label, on }] });
	const payeeGroups = (typed: string): PickGroup[] => {
		const item = (p: { displayName: string }) => ({ key: p.displayName, label: p.displayName, on: p.displayName === f.payee });
		return typed ? [{ items: bestMatches(payees, (p) => p.displayName, typed).map(item) }] : [any('Any', !f.payee), { items: payees.map(item) }];
	};
	const categoryGroupsFor = (typed: string): PickGroup[] => {
		const item = (c: { id: string; name: string }) => ({ key: c.id, label: c.name, on: c.id === f.category });
		return typed ? [{ items: bestMatches(cats, (c) => c.name, typed).map(item) }] : [any('Any', !f.category), ...categoryGroups.map((g) => ({ heading: g.name, items: g.categories.map(item) }))];
	};
	const ORDER = new Map(MODULE_PROFILES.map((p, i) => [p.type, i]));
	const accountGroups = (typed: string): PickGroup[] => {
		const list = typed ? bestMatches(accounts ?? [], (a) => a.label, typed) : (accounts ?? []);
		const types = [...new Set(list.map((a) => a.type))].sort((x, y) => (ORDER.get(x) ?? 99) - (ORDER.get(y) ?? 99));
		return [...(typed ? [] : [any('All accounts', !f.account)]), ...types.map((t) => ({ heading: sectionLabel(t), items: list.filter((a) => a.type === t).map((a) => ({ key: a.id, label: a.listLabel ?? a.label, icon: a.type, on: a.id === f.account })) }))];
	};
</script>

<PhoneFull {open} onback={back} bind:ref={sheet}>
	{#if view === 'type'}
		<PhoneTop title="Type" onback={back} />
		{#each TYPE_NAMES as [k, l] (k)}<PhoneOption label={l} on={f.type === k} onclick={() => set({ type: k })} />{/each}
	{:else if view === 'sort'}
		<PhoneTop title="Sort" onback={back} />
		{#each SORT_NAMES as [k, l] (k)}<PhoneOption label={l} on={f.sort === k} onclick={() => set({ sort: k })} />{/each}
	{:else if view === 'payee'}
		<PhonePick title="Payee" placeholder="Search payees" groups={payeeGroups} onback={back} onpick={(k) => set({ payee: k })} />
	{:else if view === 'category'}
		<PhonePick title="Category" placeholder="Search categories" groups={categoryGroupsFor} onback={back} onpick={(k) => set({ category: k })} />
	{:else if view === 'account'}
		<PhonePick title="Account" placeholder="Search accounts" groups={accountGroups} onback={back} onpick={(k) => set({ account: k })} />
	{:else if view === 'from' || view === 'to'}
		{@const at = view}
		<PhoneDate title={at === 'from' ? 'From' : 'To'} any value={f[at]} {todayIso} onback={back} onpick={(iso) => set({ [at]: iso })} />
	{:else if view === 'name'}
		<PhoneTop title="Save this filter" oncancel={back} action={{ label: 'Save', run: keep }} />
		<div class="min-h-0 flex-1 overflow-y-auto">
			<PhoneField label="Name" input="text" bind:value={name} bind:ref={nameInput} error={nameError} maxlength={TEXT_LIMITS.name} placeholder="e.g. Fuel this year" oninput={() => (nameError = undefined)} onenter={keep} />
			<p class="px-4 pt-1.5 text-body text-text-muted">Saved on this phone. It appears under Saved filters, here and in each account.</p>
		</div>
		<PhoneFoot label="Save" onclick={keep} />
	{:else}
		<PhoneTop title="Filter" oncancel={back} action={{ label: 'Show', run: () => apply(), disabled: !!wrong }} />
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
			<PhoneField label="Type" value={TYPE_NAMES.find(([k]) => k === f.type)![1]} onclick={() => void show('type')} />
			<PhoneField label="Payee" value={f.payee || 'Any'} onclick={() => void show('payee')} />
			<PhoneField label="Category" value={catName} onclick={() => void show('category')} />
			{#if accounts}<PhoneField label="Account" value={accName} onclick={() => void show('account')} />{/if}
			<PhoneField label="From" value={f.from ? formatDate(f.from) : ''} placeholder="Any date" onclick={() => void show('from')} />
			<PhoneField label="To" value={f.to ? formatDate(f.to) : ''} placeholder="Any date" error={wrong} onclick={() => void show('to')} />
			<PhoneField label="Sort" value={SORT_NAMES.find(([k]) => k === f.sort)![1]} onclick={() => void show('sort')} />
			{#if saved.length > 0 || filterOn(f)}<PhoneGroup label="Saved filters" />{/if}
			{#each saved as s (s.name)}
				<div class="flex items-center border-b border-divider pr-1">
					<button type="button" class="min-h-12 min-w-0 flex-1 truncate pl-4 text-left text-touch active:bg-control-hover" onclick={() => apply({ ...fromSaved(s), ...(accounts ? {} : { account: '' }) })}>{s.name}</button>
					<button type="button" aria-label={`Delete the filter ${s.name}`} class="grid size-11 flex-none place-items-center rounded-control active:bg-control-hover" onclick={() => forget(s.name)}><X size={20} aria-hidden="true" /></button>
				</div>
			{/each}
			{#if filterOn(f)}<PhoneOption add label="Save this filter" onclick={() => { name = ''; nameError = undefined; void show('name'); }} />{/if}
		</div>
		<PhoneFoot {label} disabled={!!wrong} onclick={() => apply()} />
	{/if}
</PhoneFull>
