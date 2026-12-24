<!-- PhoneFoot.svelte: the black button low on a full sheet, by the thumb; what went wrong stands above it. -->
<script lang="ts">
	import { CircleAlert } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let { label, onclick, busy = false, disabled = false, problem, note }: { label: string; onclick: () => void; busy?: boolean; disabled?: boolean; problem?: { title: string; text: string } | null; /** Why the button waits. */ note?: string | null } = $props();
</script>

{#if problem}
	<p class="flex flex-none items-start gap-2.5 bg-warn-weak px-4 py-2.5" role="alert"><CircleAlert size={20} class="flex-none text-warn" aria-hidden="true" /><span><b class="font-semibold">{problem.title}</b> {problem.text}</span></p>
{/if}
<div class="flex-none border-t border-divider bg-ground px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
	{#if note}<p id="phone-foot-note" class="pb-2 text-body text-text-muted">{note}</p>{/if}
	<Button class="h-12 w-full" disabled={busy || disabled} aria-describedby={note ? 'phone-foot-note' : undefined} {onclick}>{label}</Button>
</div>
