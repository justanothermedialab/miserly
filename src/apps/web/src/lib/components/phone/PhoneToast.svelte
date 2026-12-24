<!-- PhoneToast.svelte: the message at the bottom of the phone, above the bar or the keypad. -->
<script lang="ts">
	import { phoneNotice } from '$lib/phone-notice.svelte';

	let { class: cls }: { class: string } = $props();
</script>

<div role="status" class="pointer-events-none fixed inset-x-3 z-50 {cls}">
	{#if phoneNotice.text}
		<div class="pointer-events-auto flex min-h-12 items-center gap-2 rounded-control bg-primary pr-1 pl-4 text-body text-primary-foreground shadow-[var(--shadow-pop)]">
			<span class="min-w-0 flex-1 py-2">{phoneNotice.text}</span>
			{#if phoneNotice.undo}<button type="button" data-undo class="h-11 flex-none px-3 font-semibold" onclick={() => phoneNotice.undo?.()}>Undo</button>{/if}
		</div>
	{/if}
</div>
