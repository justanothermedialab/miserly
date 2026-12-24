<!-- PhoneAbout.svelte: About Miserly on a phone (the set): the mark, the version, and the window's own links, each a row. -->
<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';
	import Logomark from '$lib/components/Logomark.svelte';
	import { aboutLinks, legalLinks } from '$lib/links';
	import { version } from '../../../../package.json';
	import PhoneForm from './PhoneForm.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();
	const LINKS = [...aboutLinks(), ...legalLinks()];
</script>

<PhoneForm bind:open title="About Miserly" save={null} cancel="Close">
	<div class="flex flex-col items-center gap-6 px-4 pt-7 pb-6 text-center">
		<Logomark size={36} />
		<div><div class="text-body-lg font-semibold">Miserly</div><div class="text-body text-text-muted">Version {version}</div></div>
	</div>
	{#each LINKS as l (l.label)}
		<a href={l.href} target="_blank" rel="noreferrer" class="flex min-h-14 items-center gap-3 border-b border-divider px-4 text-touch active:bg-control-hover"><span class="flex-1">{l.label}</span><ChevronRight size={16} class="flex-none text-text-muted" aria-hidden="true" /></a>
	{/each}
	<p class="px-4 pt-3 text-body text-text-muted">© 2026 JAM Lab</p>
</PhoneForm>
