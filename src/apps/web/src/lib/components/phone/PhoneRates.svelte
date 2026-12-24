<!--
	PhoneRates.svelte: the rates typed by hand, a page behind Settings (the set), and one rate in a sheet with
	our own keys. A "Set rate" link from anywhere lands here with that currency's sheet open.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { formatMoney } from '$lib/format';
	import { useMoney } from '$lib/format-context';
	import { pressKey, typedMoney } from '$lib/keypad';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { CircleAlert } from '@lucide/svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneKeypad from './PhoneKeypad.svelte';
	import PhoneRow from './PhoneRow.svelte';
	import PhoneSay from './PhoneSay.svelte';

	interface Rate { currency: string; rate: number | null; daysAgo: number | null; stale: boolean }
	let { rows, base, first }: { rows: Rate[]; base: string; first: string | null } = $props();
	const m = useMoney();
	const post = new PhonePost();

	const age = (r: Rate) => (r.daysAgo === null ? 'Rate needed' : r.daysAgo === 0 ? 'Updated today' : r.daysAgo === 1 ? 'Updated yesterday' : `Updated ${r.daysAgo} days ago`);
	const plain = (r: number) => r.toFixed(6).replace(/0+$/u, '').replace(/\.$/u, '');
	/** Paise when that says it all, else as many digits as were typed. */
	const shown = (r: number) => (Math.abs(r * 100 - Math.round(r * 100)) < 1e-9 ? m.money(Math.round(r * 100), { currency: base }) : typedMoney(m, plain(r), base));
	const one = (c: string) => formatMoney(100, { currency: c, western: true }).replace(/\.00$/u, '');

	let open = $state(false);
	let currency = $state('');
	let value = $state('');
	/** The rate as it was: the first digit starts a new one. */
	let untyped = $state(false);
	let was = '';
	const row = $derived(rows.find((r) => r.currency === currency));
	function edit(r: Rate) {
		currency = r.currency;
		value = was = r.rate === null ? '' : plain(r.rate);
		untyped = value !== '';
		post.clear();
		open = true;
	}
	onMount(() => {
		const r = rows.find((x) => x.currency === first);
		if (r) edit(r);
	});
	function onkey(k: string) {
		value = pressKey(untyped && k !== 'del' ? '' : value, k, 6);
		untyped = false;
		post.clear();
	}
	async function save() {
		if (value === '' || Number(value) === 0) return post.fail('rate', 'Enter a rate');
		if (!(await post.send('/settings?/setRate', { currency, rate: value }, ['rate']))) return;
		await refreshInPlace();
		open = false;
		phoneNotice.show(`Saved. ${one(currency)} is ${shown(Number(value))} in every total`);
	}
	const big = $derived(value === '' ? m.money(0, { currency: base }).replace(/\.00$/u, '') : untyped ? shown(Number(value)) : typedMoney(m, value, base));
</script>

<h1 class="sr-only">Currency rates</h1>
<div class="-mt-4">
	{#each rows as r (r.currency)}
		<PhoneRow name={r.currency} sub={age(r)} subTone={r.rate === null || r.stale ? 'text-warn' : 'text-text-muted'} value={r.rate === null ? '–' : shown(r.rate)} aside={r.rate === null ? undefined : `for ${one(r.currency)}`} arrow onclick={() => edit(r)} />
	{/each}
</div>
<p class="pt-2 text-body text-text-muted">{#if rows.length === 0}No accounts in another currency. When you add one, its rate is typed here.{:else}You type each rate. Totals everywhere use it until you change it. A currency is listed once you have an account in it.{/if}</p>

<PhoneForm bind:open title={`${currency} rate`} onsave={() => void save()} dirty={value !== was} busy={post.busy} ask={`The ${currency} rate stays as it was until you save.`}>
	<div class="px-4 pt-3 pb-2 text-center">
		<span class="num block truncate font-display text-entry"><span class={untyped ? 'rounded-control bg-brand-weak' : ''}>{big}</span><i class="ml-0.5 inline-block h-8.5 w-0.5 bg-brand-mark align-middle"></i></span>
		<span class="block text-body text-text-muted">for {currency ? one(currency) : ''}</span>
		{#if row}<span class="block text-body text-text-muted">{age(row)}</span>{/if}
		<PhoneSay text={big} />
		{#if post.errors.rate}<p class="flex items-center justify-center gap-1.5 pt-1.5 text-body text-neg" role="alert"><CircleAlert size={16} class="flex-none" aria-hidden="true" />{post.errors.rate}</p>{/if}
		{#if post.problem}<p class="pt-2 text-body text-neg" role="alert">{post.problem.title} {post.problem.text}</p>{/if}
	</div>
	{#snippet foot()}<PhoneKeypad {onkey} onclear={() => { value = ''; untyped = false; }} go={{ label: 'Save', run: () => void save() }} busy={post.busy} />{/snippet}
</PhoneForm>
