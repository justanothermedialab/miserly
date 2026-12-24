<!-- PhoneSlice.svelte: a part of a whole: its name, its amount, and a bar as long as its size, in its own colour. -->
<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';

	let { href, name, value, pre, share, colour }: { href?: string; name: string; value: string; /** Before the amount, muted ("28.6%"). */ pre?: string; /** Of the longest bar, 0 to 1. */ share: number; colour: string } = $props();
</script>

<svelte:element this={href ? 'a' : 'div'} {href} class="-mx-4 flex min-h-12 items-center gap-3 border-b border-divider px-4 py-1.25 active:bg-control-hover">
	<span class="min-w-0 flex-1">
		<span class="flex justify-between gap-3 text-touch"><span class="min-w-0 truncate">{name}</span><span class="num flex-none">{#if pre}<span class="mr-3 text-body text-text-muted">{pre}</span>{/if}{value}</span></span>
		<span class="block h-1.5 min-w-2.5 rounded-xs" style="width:{Math.max(0, Math.min(1, share) * 100).toFixed(1)}%;background:{colour}" aria-hidden="true"></span>
	</span>
	{#if href}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />{/if}
</svelte:element>
