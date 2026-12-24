<!--
	EditNotice.svelte: the message for a figure changed in place, with Undo, over the bottom of the page. No row
	moves for it: the page keeps this much clear under the last row and when a cell is brought into view
	(`scroll-pb-15` on #app-content), so it covers no cell being typed in.
-->
<script lang="ts">
	import StatusBar from '$lib/components/StatusBar.svelte';
	import { Button } from '$lib/components/ui/button';
	import { editNotice } from '$lib/edit-notice.svelte';

	const n = $derived(editNotice.now);
</script>

<div class="pointer-events-none absolute inset-x-section bottom-3 z-30 flex justify-center phone:hidden">
	{#if n}
		<!-- Solid under the message's tint, or the rows would show through it; gone with the message. -->
		<div class="pointer-events-auto max-w-full rounded-overlay has-data-[slot=status-bar]:bg-background has-data-[slot=status-bar]:shadow-[var(--shadow-pop)]">
			<StatusBar trigger={n} intent={n.bad ? 'error' : 'success'} stay={n.undo ? 10_000 : 5000} ondismiss={() => editNotice.clear()}>
				{n.text}
				{#snippet action()}
					{#if n.undo}<Button type="button" data-undo variant="ghost" size="xs" class="text-brand-ink" disabled={editNotice.busy} onclick={() => void editNotice.undo()}>Undo</Button>{/if}
				{/snippet}
			</StatusBar>
		</div>
	{/if}
</div>
