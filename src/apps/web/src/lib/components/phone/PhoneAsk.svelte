<!--
	PhoneAsk.svelte: a question before something is lost or can't be undone: a short sheet from the bottom,
	the answer and the way back. The safe answer is black when the question is about throwing away.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import PhoneSheet from './PhoneSheet.svelte';

	let {
		open = $bindable(false),
		title,
		children,
		yes,
		no = 'Cancel',
		danger = true,
		safe = false,
		busy = false,
		onyes
	}: {
		open?: boolean;
		title: string;
		children: Snippet;
		yes: string;
		no?: string;
		danger?: boolean;
		/** The way back comes first, in black ("Keep typing"). */
		safe?: boolean;
		busy?: boolean;
		onyes: () => void;
	} = $props();
</script>

<PhoneSheet bind:open {title}>
	<p class="px-4 pb-4 text-body">{@render children()}</p>
	<div class="flex gap-2 px-4 {safe ? 'flex-col-reverse' : 'flex-col'}">
		<Button variant={danger ? 'outline' : 'default'} class="h-12 {danger ? 'text-neg' : ''}" disabled={busy} onclick={onyes}>{yes}</Button>
		<Button variant={safe ? 'default' : 'outline'} class="h-12" onclick={() => (open = false)}>{no}</Button>
	</div>
</PhoneSheet>
