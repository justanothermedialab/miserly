<!--
	PhoneRow.svelte: one thing that opens a page (an account, a section, "All transactions"): a name
	with a line under it, its figure with a line under that, and the arrow (the set: every row that
	opens a page has one). A button when it opens a sheet instead, without the arrow.
-->
<script lang="ts">
	import { ChevronRight, Plus } from '@lucide/svelte';
	import ColourIcon from '$lib/components/ColourIcon.svelte';

	let {
		href,
		onclick,
		icon,
		name,
		sub,
		subTone = 'text-text-muted',
		value,
		tone = '',
		aside,
		asideTone = 'text-text-muted',
		inset = false,
		arrow = false
	}: {
		href?: string;
		onclick?: () => void;
		/** A section's colour icon, or "add" for the plus. */
		icon?: string;
		name: string;
		sub?: string;
		subTone?: string;
		value?: string;
		tone?: string;
		aside?: string;
		asideTone?: string;
		/** Under the row above (an EPF's EPS). */
		inset?: boolean;
		/** A button that opens something to change, as the set's rows with an arrow do. */
		arrow?: boolean;
	} = $props();
	const cls = $derived(`-mx-4 flex min-h-14 items-center gap-3 border-b border-divider py-1.5 pr-4 text-left active:bg-control-hover ${inset ? 'pl-13' : 'pl-4'}`);
</script>

{#snippet inside()}
	{#if icon === 'add'}<span class="grid size-6 flex-none place-items-center"><Plus size={20} aria-hidden="true" /></span>{:else if icon && !inset}<ColourIcon name={icon} size={24} />{/if}
	<span class="min-w-0 flex-1">
		<span class="block truncate text-touch">{name}</span>
		{#if sub}<span class="num block truncate text-body {subTone}">{sub}</span>{/if}
	</span>
	{#if value}
		<span class="max-w-[50%] flex-none text-right">
			<span class="num block text-touch {tone}">{value}</span>
			{#if aside}<span class="num block truncate text-body {asideTone}">{aside}</span>{/if}
		</span>
	{/if}
{/snippet}

{#if href}
	<a {href} class={cls}>{@render inside()}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" /></a>
{:else}
	<button type="button" {onclick} class="{cls} w-[calc(100%+2rem)]">{@render inside()}{#if arrow}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />{/if}</button>
{/if}
