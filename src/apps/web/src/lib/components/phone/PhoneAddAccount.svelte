<!--
	PhoneAddAccount.svelte: Add account on a phone (the set): what kind, then its amount on our own keys, its
	name, its date and the details it can have. It posts what the window's dialog posts (`/accounts?/create`)
	and opens the new account. The Indian schemes are a page of their own and always in rupees (S1 RD16).
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { CircleAlert } from '@lucide/svelte';
	import { AccountForm } from '$lib/account-form.svelte';
	import ColourIcon from '$lib/components/ColourIcon.svelte';
	import { SUPPORTED_CURRENCIES } from '$lib/currencies';
	import { formatDate } from '$lib/dates';
	import { useMoney } from '$lib/format-context';
	import { typedMoney } from '$lib/keypad';
	import { FOLDED_GROUPS, nameExample, profileEntries, profilesByGroup, type InfoField, type ModuleProfile } from '$lib/modules';
	import { spokenBalance } from '$lib/phone';
	import { historySettled } from '$lib/phone-history.svelte';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import PhoneAccountInfo from './PhoneAccountInfo.svelte';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneFigure from './PhoneFigure.svelte';
	import PhoneFoot from './PhoneFoot.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneInfoPage from './PhoneInfoPage.svelte';
	import PhoneKeypad from './PhoneKeypad.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhonePick from './PhonePick.svelte';
	import PhoneSay from './PhoneSay.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { request }: { request: { type: string | null; seq: number } | null } = $props();
	const m = useMoney();
	const base = $derived((page.data.baseCurrency as string | undefined) ?? 'INR');

	type Entry = { key: string; profile: ModuleProfile; label: string; preset: Readonly<Record<string, string>> };
	const GROUPS = profilesByGroup()
		.map((g) => ({ group: g.group, entries: g.profiles.filter((p) => !p.comingSoon).flatMap((p) => profileEntries(p).map((e): Entry => ({ key: `${p.type}:${e.label}`, profile: p, ...e }))) }))
		.filter((g) => g.entries.length > 0);
	const ALL = GROUPS.flatMap((g) => g.entries);
	/** What each Indian scheme is, in a line; its own words, which are longer, are the window's. */
	const NOTES: Record<string, string> = { ppf: 'Public Provident Fund', epf: 'Provident fund from your job, with its EPS', sgb: 'SGB, in grams', nps: 'The pension account', npsTier2: 'The one you can withdraw from' };
	const folded = (e: Entry) => GROUPS.some((g) => !!FOLDED_GROUPS[g.group] && g.entries.includes(e));

	const post = new PhonePost();
	let form = $state.raw(new AccountForm());
	let blank = '';
	let open = $state(false);
	let step = $state<'types' | 'india' | 'form'>('types');
	let entry = $state.raw<Entry>(ALL[0]!);
	let view = $state<null | 'currency' | 'date' | InfoField>(null);
	let nameInput = $state<HTMLInputElement | null>(null);
	/** A section's Add account starts on the form: there is no list behind it. */
	let straight = $state(false);
	const profile = $derived(entry.profile);
	const fixed = $derived(profile.currency ?? null);
	const currency = $derived(fixed ?? form.currency);
	const holding = $derived(profile.onboarding === 'investedValue');
	const main = $derived(holding ? 'invested' : profile.onboarding === 'balance' ? 'opening' : 'outstanding');
	const text = $derived(form.get(main));
	const big = $derived(`${form.minus[main] ? '−' : ''}${text === '' ? m.money(0, { currency }).replace(/\.00$/u, '') : form.typing === main && !form.untyped ? typedMoney(m, text, currency) : m.money(Math.round(Number(text) * 100), { currency })}`);
	/** A start date is needed once there is an amount (F1 RD12). */
	const dated = $derived(Number(text) > 0);

	const today = () => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	function pick(e: Entry) {
		entry = e;
		form = new AccountForm();
		form.currency = base;
		form.date = today();
		form.info = { ...e.preset };
		blank = form.snapshot();
		post.clear();
		view = null;
		step = 'form';
		form.type(e.profile.onboarding === 'investedValue' ? 'invested' : e.profile.onboarding === 'balance' ? 'opening' : 'outstanding');
	}
	$effect(() => {
		const r = request;
		if (!r) return;
		untrack(() => {
			const wanted = r.type ? ALL.find((e) => e.profile.type === r.type) : undefined;
			straight = !!wanted;
			if (wanted) pick(wanted);
			else step = 'types';
			open = true;
		});
	});
	const dirty = $derived(step === 'form' && form.snapshot() !== blank);

	const next = $derived(form.name.trim() === '' ? { label: 'Name', run: () => nameInput?.focus() } : { label: 'Save', run: () => void save() });
	async function save() {
		if (form.name.trim() === '') {
			post.fail('name', 'Give the account a name');
			nameInput?.focus();
			return;
		}
		const info = Object.fromEntries(profile.infoFields.map((f) => [`info_${f.key}`, form.info[f.key] ?? '']));
		const body = { type: profile.type, name: form.name.trim(), currency, [main]: form.posted(main), ...(holding ? { currentValue: form.posted('currentValue'), childOpening: form.posted('childOpening') } : {}), openingDate: dated ? form.date : '', ...info };
		if (!(await post.send('/accounts?/create', body, ['name', 'currency', 'openingDate', 'opening', 'invested', 'outstanding', 'currentValue', 'childOpening', ...Object.keys(info)], 'Not added'))) {
			if (post.problem) form.typing = null;
			return;
		}
		const id = post.data.accountId as string | undefined;
		open = false;
		await historySettled();
		await goto(id ? `/accounts/${id}` : '/accounts', { invalidateAll: true });
	}
	const currencies = (typed: string) => [{ items: SUPPORTED_CURRENCIES.filter((c) => c.toLowerCase().includes(typed.toLowerCase())).map((c) => ({ key: c, label: c, on: c === form.currency })) }];
</script>

{#snippet kinds(list: Entry[])}
	{#each list as e (e.key)}
		<PhoneOption label={e.label} note={folded(e) ? (NOTES[e.profile.type] ?? e.profile.description) : undefined} tall opens onclick={() => pick(e)}>{#snippet lead()}<ColourIcon name={e.profile.type} size={24} />{/snippet}</PhoneOption>
	{/each}
{/snippet}

{#if step === 'form'}
	<PhoneForm
		bind:open
		title={entry.label}
		onsave={() => void save()}
		{dirty}
		busy={post.busy}
		problem={post.problem}
		askTitle="Throw this away?"
		ask={`${form.name.trim() || 'This account'} hasn't been added.`}
		onback={straight ? undefined : () => (step = folded(entry) ? 'india' : 'types')}
		inside={view !== null}
		onleave={() => (view = null)}
	>
		<button type="button" class="block w-full px-4 pt-3 pb-2 text-center" onclick={() => form.type(main)}>
			<span class="num block truncate font-display {big.length > 14 ? 'text-title' : 'text-entry'}"><span class={form.typing === main && form.untyped ? 'rounded-control bg-brand-weak' : ''}>{big}</span>{#if form.typing === main}<i class="ml-0.5 inline-block h-8.5 w-0.5 bg-brand-mark align-middle"></i>{/if}</span>
			<span class="block text-body text-text-muted">{profile.openingLabel}{main === 'outstanding' && form.minus[main] ? ', in credit' : ''}</span>
		</button>
		{#if form.typing === main}<PhoneSay text={spokenBalance(big).replace('balance ', '')} />{/if}
		{#if post.errors[main]}<p class="-mt-1 flex items-center justify-center gap-1.5 pb-2 text-body text-neg" role="alert"><CircleAlert size={16} class="flex-none" aria-hidden="true" />{post.errors[main]}</p>{/if}
		<PhoneField label="Name" input="text" bind:value={form.name} bind:ref={nameInput} error={post.errors.name} maxlength={TEXT_LIMITS.name} placeholder={nameExample(entry.profile.type, entry.label)} onfocus={() => (form.typing = null)} oninput={() => post.clear('name')} />
		{#if holding}<PhoneFigure {form} field="currentValue" label="Current value" {currency} placeholder="Optional" error={post.errors.currentValue} />{/if}
		{#if profile.child}<PhoneFigure {form} field="childOpening" label={profile.child.openingLabel} {currency} placeholder="Optional" error={post.errors.childOpening} />{/if}
		{#if fixed}<PhoneField label="Currency" value={fixed} still />{:else}<PhoneField label="Currency" value={form.currency} error={post.errors.currency} onclick={() => (view = 'currency')} />{/if}
		{#if dated}<PhoneField label="As of" value={formatDate(form.date)} error={post.errors.openingDate} onclick={() => (view = 'date')} />{/if}
		<PhoneAccountInfo {form} fields={profile.infoFields} {currency} errors={post.errors} onpick={(f) => (view = f)} />
		{#snippet foot()}
			{#if form.typing !== null}
				<PhoneKeypad onkey={(k) => { form.key(k); post.clear(form.typing ?? undefined); }} onsign={form.typing === main && !holding ? () => form.flip(main) : undefined} onclear={form.typing === main && !holding ? undefined : () => form.clear()} go={next} busy={post.busy} />
			{:else}<PhoneFoot label="Save" onclick={() => void save()} busy={post.busy} problem={post.problem} />{/if}
		{/snippet}
		{#snippet page()}
			{#if view === 'currency'}
				<PhonePick title="Currency" placeholder="Search currencies" note="Chosen once: it stays with the account." groups={currencies} onback={() => (view = null)} onpick={(c) => { form.currency = c; post.clear('currency'); view = null; }} />
			{:else if view === 'date'}
				<PhoneDate title="As of" value={form.date} todayIso={today()} onback={() => (view = null)} onpick={(iso) => { form.date = iso; post.clear('openingDate'); view = null; }} />
			{:else if view}
				<PhoneInfoPage {form} field={view} todayIso={today()} onback={() => (view = null)} />
			{/if}
		{/snippet}
	</PhoneForm>
{:else}
	<PhoneForm bind:open title={step === 'india' ? 'India' : 'Add account'} save={null} onback={step === 'india' ? () => (step = 'types') : undefined}>
		{#if step === 'india'}
			{@render kinds(GROUPS.filter((g) => FOLDED_GROUPS[g.group]).flatMap((g) => g.entries))}
		{:else}
			{#each GROUPS.filter((g) => !FOLDED_GROUPS[g.group]) as g (g.group)}
				<PhoneGroup label={g.group} />
				{@render kinds(g.entries)}
			{/each}
			{#each GROUPS.filter((g) => FOLDED_GROUPS[g.group]) as g (g.group)}<PhoneOption label={`${g.group}: ${FOLDED_GROUPS[g.group]}`} opens onclick={() => (step = 'india')} />{/each}
		{/if}
	</PhoneForm>
{/if}
