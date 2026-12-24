<!-- PhoneCards.svelte: Assets and Liabilities, the same two cards on the Dashboard and on Accounts. -->
<script lang="ts">
	import { useMoney } from '$lib/format-context';
	import { wholeMoney } from '$lib/phone';

	let { assetsPaise, liabilitiesPaise }: { assetsPaise: number; liabilitiesPaise: number } = $props();
	const m = useMoney();
	const show = (paise: number) => (m.compact ? m.money(paise, { compact: true }) : wholeMoney(m, paise));
</script>

<!-- One under the other when the phone's text is large: a figure is never cut short. -->
<div class="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
	{#each [['Assets', assetsPaise], ['Liabilities', liabilitiesPaise]] as [label, paise] (label)}
		<div class="min-w-0 rounded-control border border-border bg-surface px-3 py-2">
			<div class="text-caption text-text-muted">{label}</div>
			<div class="num truncate text-body-lg font-semibold">{show(paise as number)}</div>
		</div>
	{/each}
</div>
