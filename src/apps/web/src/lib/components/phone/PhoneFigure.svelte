<!-- PhoneFigure.svelte: an amount in a form's row, typed on our own keys: a tap puts them under it, as Received and Rate have in Add transaction. -->
<script lang="ts">
	import { CircleAlert } from '@lucide/svelte';
	import type { AccountForm } from '$lib/account-form.svelte';
	import { useMoney } from '$lib/format-context';
	import { typedMoney } from '$lib/keypad';

	let { form, field, label, currency, placeholder = 'None', error, onopen }: { form: AccountForm; field: string; label: string; currency: string; placeholder?: string; error?: string; onopen?: () => void } = $props();
	const m = useMoney();
	const on = $derived(form.typing === field);
	const text = $derived(form.get(field));
</script>

<button type="button" class="flex min-h-13 w-full items-center gap-3 border-b px-4 py-1 text-left text-touch active:bg-control-hover {error ? 'border-b-2 border-b-neg' : on ? 'border-b-2 border-b-brand-mark' : 'border-divider'}" onclick={() => { form.type(field); onopen?.(); }}>
	<span class="max-w-[62%] flex-none text-text-muted">{label}</span>
	<span class="num min-w-0 flex-1 truncate text-right {text ? '' : 'text-text-muted'}"><span class={on && form.untyped ? 'rounded-control bg-brand-weak' : ''}>{text ? `${form.minus[field] ? '−' : ''}${typedMoney(m, text, currency)}` : on ? '' : placeholder}</span>{#if on}<i class="ml-0.5 inline-block h-5 w-0.5 bg-brand-mark align-middle"></i>{/if}</span>
</button>
{#if error}<p class="flex items-start gap-1.5 px-4 pt-1.5 pb-1 text-body text-neg" role="alert"><CircleAlert size={16} class="mt-0.5 flex-none" aria-hidden="true" /><span>{error}</span></p>{/if}
