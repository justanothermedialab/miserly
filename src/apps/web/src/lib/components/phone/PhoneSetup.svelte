<!--
	PhoneSetup.svelte: the first time, on a phone (the set, H1): the code the server printed where it asks for
	one, a login, and the currency and the month the year starts in, each a page. It posts what the window's form does.
-->
<script lang="ts">
	import { BASE_CURRENCY_CHOICES, DEFAULT_BASE_CURRENCY, defaultYearStartFor } from '$lib/currencies';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import PhoneField from './PhoneField.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhonePick from './PhonePick.svelte';
	import PhoneStart from './PhoneStart.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { needsCode, message, field }: { needsCode: boolean; message?: string; /** The field the message is about. */ field: string | null } = $props();
	let view = $state<null | 'currency' | 'year'>(null);
	let currency = $state<string>(DEFAULT_BASE_CURRENCY);
	let picked = $state<1 | 4 | null>(null);
	/** April follows rupees and January any other currency, until a month is picked. */
	const year = $derived(picked ?? defaultYearStartFor(currency));
	const YEARS = [[1, 'January'], [4, 'April']] as const;
	const of = (f: string) => (field === f ? message : undefined);
	const currencies = (typed: string) => [{ items: BASE_CURRENCY_CHOICES.filter((c) => c.toLowerCase().includes(typed.toLowerCase())).map((c) => ({ key: c as string, label: c as string, on: c === currency })) }];
	const hint = 'px-4 pt-1.5 pb-1 text-body text-text-muted';
</script>

<PhoneStart title={needsCode ? 'Set up' : 'Create your login'} label="Create login" problem={field === null ? message : null}>
	{#if needsCode}
		<PhoneField label="Setup code" name="setupCode" input="username" required error={of('setupCode')} placeholder="e.g. K7QM-2PXD-9TRA" enterkeyhint="next" />
		<p class={hint}>In the server's log, on the line “miserly setup code:”. Each start prints a new one: use the latest.</p>
	{/if}
	<PhoneField label="Username" name="username" input="username" autocomplete="username" required maxlength={TEXT_LIMITS.username} error={of('username')} placeholder="e.g. priya" enterkeyhint="next" />
	<PhoneField label="Password" name="password" input="password" autocomplete="new-password" required minlength={10} maxlength={TEXT_LIMITS.password} error={of('password')} enterkeyhint="next" />
	<p class={hint}>At least 10 characters, not your username.</p>
	<PhoneField label="Your name" name="displayName" input="text" maxlength={TEXT_LIMITS.displayName} placeholder="Optional" enterkeyhint="next" />
	<PhoneField label="Group name" name="circleName" input="text" maxlength={TEXT_LIMITS.displayName} placeholder="Optional, if others will use it" />
	<PhoneField label="Currency for totals" value={currency} error={of('baseCurrency')} onclick={() => (view = 'currency')} />
	<PhoneField label="Year starts in" value={YEARS.find(([y]) => y === year)?.[1] ?? ''} error={of('yearStart')} onclick={() => (view = 'year')} />
	<p class={hint}>Choose these now: they can't be changed later.</p>
	<input type="hidden" name="baseCurrency" value={currency} />
	<input type="hidden" name="yearStart" value={year} />
</PhoneStart>

<PhoneFull open={view !== null} onback={() => (view = null)}>
	{#if view === 'currency'}
		<PhonePick title="Currency for totals" placeholder="Search currencies" note="Net worth and reports add up in this." groups={currencies} onback={() => (view = null)} onpick={(c) => { currency = c; view = null; }} />
	{:else}
		<PhoneTop title="Year starts in" onback={() => (view = null)} />
		<p class="px-4 pt-1.5 pb-2.5 text-body text-text-muted">For the year in reports.</p>
		{#each YEARS as [y, l] (y)}<PhoneOption label={l} on={y === year} onclick={() => { picked = y; view = null; }} />{/each}
	{/if}
</PhoneFull>
