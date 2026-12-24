<!-- PhoneInfoPage.svelte: the page a detail opens inside the sheet: its choices with None first, or a date. -->
<script lang="ts">
	import type { AccountForm } from '$lib/account-form.svelte';
	import type { InfoField } from '$lib/modules';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { form, field, todayIso, onback }: { form: AccountForm; field: InfoField; todayIso: string; onback: () => void } = $props();
	const set = (v: string) => {
		form.info[field.key] = v;
		onback();
	};
</script>

{#if field.type === 'date'}
	<PhoneDate title={field.label} any none="None" value={form.info[field.key] ?? ''} {todayIso} {onback} onpick={set} />
{:else}
	<PhoneTop title={field.label} {onback} />
	<div class="min-h-0 flex-1 overflow-y-auto">
		<PhoneOption label="None" on={!form.info[field.key]} onclick={() => set('')} />
		{#each field.options ?? [] as o (o)}<PhoneOption label={o} on={form.info[field.key] === o} onclick={() => set(o)} />{/each}
	</div>
{/if}
