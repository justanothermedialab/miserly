<!-- PhoneAccountInfo.svelte: a type's optional details (rate, maturity, credit limit...), the same in Add and Edit account (S5 RD8). A list or a date opens a page of the sheet. -->
<script lang="ts">
	import type { AccountForm } from '$lib/account-form.svelte';
	import { formatDate } from '$lib/dates';
	import type { InfoField } from '$lib/modules';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import PhoneField from './PhoneField.svelte';
	import PhoneFigure from './PhoneFigure.svelte';
	import PhoneGroup from './PhoneGroup.svelte';

	let { form, fields, currency, errors, onpick, onfigure }: { form: AccountForm; fields: readonly InfoField[]; currency: string; errors: Record<string, string>; onpick: (f: InfoField) => void; onfigure?: () => void } = $props();
</script>

{#if fields.length > 0}
	<PhoneGroup label="Details (optional)" />
	{#each fields as f (f.key)}
		{@const error = errors[`info_${f.key}`]}
		{#if f.type === 'number'}
			<PhoneFigure {form} field={`info_${f.key}`} label={f.label} {currency} {error} onopen={onfigure} />
		{:else if f.type === 'text'}
			<PhoneField label={f.label.replace(' (%)', '')} unit={/%/u.test(f.label) && form.info[f.key] ? '%' : undefined} input={/%/u.test(f.label) ? 'decimal' : 'text'} bind:value={() => form.info[f.key] ?? '', (v) => (form.info[f.key] = v)} {error} placeholder="None" maxlength={TEXT_LIMITS.details} onfocus={() => (form.typing = null)} />
		{:else}
			<PhoneField label={f.label} value={f.type === 'date' && form.info[f.key] ? formatDate(form.info[f.key]!) : (form.info[f.key] ?? '')} placeholder="None" {error} onclick={() => onpick(f)} />
		{/if}
	{/each}
{/if}
