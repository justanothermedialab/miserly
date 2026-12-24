<!-- PhoneChip.svelte: what a list or a report is narrowed to, under the title; a tap changes it. -->
<script lang="ts">
	import { ChevronDown } from '@lucide/svelte';

	let { label, onclick }: { label: string; onclick: () => void } = $props();
</script>

<button type="button" {onclick} class="flex h-11 max-w-60 flex-none items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3 text-body active:bg-control-hover"><span class="truncate">{label}</span><ChevronDown size={16} class="flex-none" aria-hidden="true" /></button>
