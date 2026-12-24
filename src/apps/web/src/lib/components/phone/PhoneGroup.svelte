<!-- PhoneGroup.svelte: a heading over rows; with `onclick` or `href` it opens a page of its own, so it has the arrow. -->
<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';

	let { label, value, href, onclick, spoken }: { label: string; value?: string; href?: string; onclick?: () => void; /** Its name aloud when the words alone don't say what a tap does. */ spoken?: string } = $props();
	const cls = 'flex min-h-11 w-full items-center gap-3 px-4 pt-4 pb-1 text-left text-caption font-semibold text-text-muted';
</script>

<h2>
	{#if href || onclick}
		<svelte:element this={href ? 'a' : 'button'} {href} type={href ? undefined : 'button'} role={href ? undefined : 'button'} {onclick} aria-label={spoken} class="{cls} active:bg-control-hover">
			<span class="min-w-0 flex-1 truncate">{label}</span>{#if value}<span class="num">{value}</span>{/if}<ChevronRight size={16} class="-ml-1 flex-none" aria-hidden="true" />
		</svelte:element>
	{:else}
		<span class={cls}><span class="min-w-0 flex-1 truncate">{label}</span>{#if value}<span class="num">{value}</span>{/if}</span>
	{/if}
</h2>
