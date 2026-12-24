<!--
	PhoneTop.svelte: the bar on top of a full sheet, 52 px. Its first page has Cancel and the action;
	a page inside it has Back.
-->
<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { ArrowLeft } from '@lucide/svelte';

	let {
		title,
		oncancel,
		onback,
		cancel = 'Cancel',
		action
	}: { title: string; oncancel?: () => void; onback?: () => void; /** "Close" when there is nothing to cancel. */ cancel?: string; action?: { label: string; run: () => void; busy?: boolean; disabled?: boolean } } = $props();
	const txt = 'h-11 flex-none rounded-control px-2 text-touch active:bg-control-hover disabled:opacity-50';
</script>

<div class="flex h-13 flex-none items-center gap-1 bg-ground pl-1 {onback && !action ? 'pr-4' : 'pr-2'}">
	{#if onback}
		<button type="button" aria-label="Back" class="grid size-11 flex-none place-items-center rounded-control active:bg-control-hover" onclick={onback}><ArrowLeft size={20} aria-hidden="true" /></button>
	{:else}
		<button type="button" class={txt} onclick={oncancel}>{cancel}</button>
	{/if}
	<Dialog.Title class="min-w-0 flex-1 truncate text-body-lg font-semibold {onback ? '' : 'ml-1'}">{title}</Dialog.Title>
	{#if action}<button type="button" class="{txt} font-semibold" disabled={action.busy || action.disabled} onclick={action.run}>{action.label}</button>{/if}
</div>
