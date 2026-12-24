<script lang="ts">
	import { untrack } from 'svelte';
	import { PagedList, newestFirst, type ListBase } from '$lib/register/pages.svelte';

	type Row = { id: string; date: string };
	let { base, expose }: { base: ListBase<Row>; expose: (l: PagedList<Row>) => void } = $props();
	const list = new PagedList<Row>(() => base, (after) => `/rows?after=${after}`, newestFirst);
	untrack(() => expose(list));
</script>

<p>{list.steady.map((r) => r.id).join('')}</p>
