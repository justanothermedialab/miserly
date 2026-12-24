<!--
	PhoneEmpty.svelte: what an empty page shows on a phone (the set): in the middle of the page, an icon, a
	line, a sentence, and one button as wide as the page. Also a page that is gone or can't be reached.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import ColourIcon from '$lib/components/ColourIcon.svelte';
	import { Button } from '$lib/components/ui/button';

	interface Act { label: string; href?: string; run?: () => void }
	let { icon, glyph: Glyph, title, text, action, second, quiet = false, under = false }: { icon?: string; glyph?: Component<{ size?: number; class?: string }>; title: string; text?: string; action?: Act; second?: Act; /** The action isn't the page's main one: outlined. */ quiet?: boolean; /** Something of the page's stands above it. */ under?: boolean } = $props();
</script>

<div class="flex {under ? 'min-h-[calc(100dvh_-_13rem_-_var(--caption-h))]' : 'min-h-[calc(100dvh_-_9.75rem_-_var(--caption-h))]'} flex-col items-center justify-center gap-2 py-6 text-center">
	{#if icon}<ColourIcon name={icon} size={32} />{:else if Glyph}<Glyph size={32} class="text-text-muted" />{/if}
	<div class="text-body-lg font-semibold">{title}</div>
	{#if text}<div class="max-w-82 text-body text-text-muted">{text}</div>{/if}
	{#if action}<Button variant={quiet ? 'outline' : 'default'} class="mt-3 h-12 w-full" href={action.href} onclick={action.run}>{action.label}</Button>{/if}
	{#if second}<Button variant="outline" class="h-12 w-full" href={second.href} onclick={second.run}>{second.label}</Button>{/if}
</div>
