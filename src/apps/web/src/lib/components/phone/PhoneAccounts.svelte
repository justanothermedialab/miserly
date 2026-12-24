<!--
	PhoneAccounts.svelte: Accounts on a phone (the set): what you own and owe, then every account under
	its section, two lines each: its name and what it did this month, its value in the currency for
	totals and, under it, its own currency or the whole of a shared one. Nothing slides sideways.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { ChevronRight } from '@lucide/svelte';
	import { openAddAccount } from '$lib/add-account';
	import { formatDate } from '$lib/dates';
	import { formatShare } from '$lib/format';
	import { useMoney } from '$lib/format-context';
	import { sectionLabel } from '$lib/modules';
	import { signedWhole, wholeMoney } from '$lib/phone';
	import PhoneCards from './PhoneCards.svelte';
	import PhoneEmpty from './PhoneEmpty.svelte';
	import PhoneRow from './PhoneRow.svelte';

	interface Account { id: string; name: string; type: string; currency: string; balancePaise: number; fullPaise: number; shareBp: number | null; baseApproxPaise: number | null; changeBasePaise: number | null }
	interface Old { id: string; name: string; label: string; currency: string; balancePaise: number; heldUntil?: string }
	let {
		groups,
		closed,
		left,
		base,
		totals
	}: {
		groups: { type: string; accounts: Account[]; subtotal: number }[];
		closed: Old[];
		left: Old[];
		base: string;
		totals: { assetsPaise: number; liabilitiesPaise: number } | null;
	} = $props();
	const m = useMoney();
	let showClosed = $state(false);
	let closedList = $state<HTMLElement | null>(null);
	/** The list opens at the page's end, under the bar: it is brought into view. */
	async function toggleClosed() {
		showClosed = !showClosed;
		await tick();
		closedList?.scrollIntoView({ block: 'nearest' });
	}
	const old = $derived(closed.length + left.length);

	const noRate = (a: Account) => a.currency !== base && a.baseApproxPaise === null;
	const change = (a: Account) =>
		noRate(a) ? 'Rate needed' : a.changeBasePaise ? `${signedWhole(m, a.changeBasePaise)} this month` : 'No change this month';
	function aside(a: Account): string | undefined {
		if (a.shareBp !== null) return `${formatShare(a.shareBp)} of ${wholeMoney(m, a.fullPaise, a.currency)}`;
		return a.currency !== base && !noRate(a) ? m.money(a.balancePaise, { currency: a.currency }) : undefined;
	}
</script>

{#if groups.length === 0}
	<PhoneEmpty icon="accounts" title="No accounts yet" text="Add a bank account, a card or an investment." action={{ label: 'Add account', run: () => openAddAccount() }} />
{:else}
	{#if totals}<PhoneCards {...totals} />{/if}
	{#each groups as g (g.type)}
		<section>
			<h2 class="-mx-4">
				<a href={`/sections/${g.type}`} class="flex min-h-11 items-center gap-3 px-4 pt-4 pb-1 text-caption font-semibold text-text-muted active:bg-control-hover">
					<span class="flex-1">{sectionLabel(g.type)}</span><span class="num">{wholeMoney(m, g.subtotal)}</span><ChevronRight size={16} class="-ml-1 flex-none" aria-hidden="true" />
				</a>
			</h2>
			{#each g.accounts as a (a.id)}
				<PhoneRow
					href={`/accounts/${a.id}`}
					icon={a.type}
					name={a.name}
					sub={change(a)}
					subTone={noRate(a) ? 'text-warn' : 'text-text-muted'}
					value={a.currency === base ? wholeMoney(m, a.balancePaise) : noRate(a) ? m.money(a.balancePaise, { currency: a.currency }) : wholeMoney(m, a.baseApproxPaise!)}
					aside={aside(a)}
				/>
			{/each}
		</section>
	{/each}
	<PhoneRow icon="add" name="Add account" onclick={() => openAddAccount()} />
{/if}
{#if old > 0}
	<PhoneRow name={`${showClosed ? 'Hide' : 'Show'} closed (${old})`} onclick={() => void toggleClosed()} />
	{#if showClosed}
		<div bind:this={closedList}>
		{#each closed as a (a.id)}
			<PhoneRow href={`/accounts/${a.id}`} name={a.name} sub={`${a.label}, closed`} value={m.money(a.balancePaise, { currency: a.currency })} />
		{/each}
		{#each left as a (a.id)}
			<PhoneRow href={`/accounts/${a.id}`} name={a.name} sub={`Shared with you until ${formatDate(a.heldUntil!)}`} value={m.money(a.balancePaise, { currency: a.currency })} />
		{/each}
		</div>
	{/if}
{/if}
