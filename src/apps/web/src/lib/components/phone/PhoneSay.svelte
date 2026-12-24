<!-- PhoneSay.svelte: a figure typed on our own keys, said aloud once the typing pauses (they aren't a field, so a screen reader hears nothing else). -->
<script lang="ts">
	import { untrack } from 'svelte';

	let { text }: { text: string } = $props();
	let said = $state('');
	let first = true;
	$effect(() => {
		const now = text;
		if (first) return void (first = false);
		const t = setTimeout(() => untrack(() => (said = now)), 700);
		return () => clearTimeout(t);
	});
</script>

<span class="sr-only" aria-live="polite" data-say>{said}</span>
