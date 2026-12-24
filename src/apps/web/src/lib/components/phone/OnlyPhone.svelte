<!-- OnlyPhone.svelte: a page only a phone has. A window made wide, or a link opened on a computer, goes to the window's own. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { usePhone } from '$lib/phone-context.svelte';

	let { instead, children }: { instead: string; children: Snippet } = $props();
	const phone = usePhone();
	$effect(() => {
		if (!phone.current) void goto(instead, { replaceState: true });
	});
</script>

{#if phone.current}{@render children()}{/if}
