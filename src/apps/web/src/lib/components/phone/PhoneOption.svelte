<!-- PhoneOption.svelte: one choice in a list, the tick on the one that is on; a line under it when it needs one. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Check, ChevronRight, Plus } from '@lucide/svelte';

	let { label, note, on = false, opens = false, value, lead, add = false, tall = add, strong = false, onclick, warn = false }: { label: string; note?: string; on?: boolean; /** Opens another page. */ opens?: boolean; value?: string; lead?: Snippet; /** The plus before it. */ add?: boolean; /** 56 px, as a row with an icon is. */ tall?: boolean; /** The value is a figure to read, not a hint. */ strong?: boolean; onclick: () => void; /** The note asks for something. */ warn?: boolean } = $props();
</script>

<button type="button" {onclick} aria-current={on ? 'true' : undefined} class="flex {tall ? 'min-h-14' : 'min-h-12'} w-full items-center gap-3 border-b border-divider px-4 py-1.5 text-left text-touch active:bg-control-hover">
	{@render lead?.()}{#if add}<span class="grid size-6 flex-none place-items-center"><Plus size={20} aria-hidden="true" /></span>{/if}
	<span class="min-w-0 flex-1"><span class="block truncate">{label}</span>{#if note}<span class="block text-body {warn ? 'text-warn' : 'text-text-muted'}">{note}</span>{/if}</span>
	{#if value}<span class="num flex-none {strong ? '' : 'text-body text-text-muted'}">{value}</span>{/if}
	{#if opens}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />{/if}
	{#if on}<Check size={20} class="flex-none" aria-hidden="true" />{/if}
</button>
