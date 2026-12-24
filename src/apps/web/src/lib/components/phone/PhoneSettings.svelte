<!--
	PhoneSettings.svelte: Settings on a phone (the set): one row for each, its value at the right and its
	choices a page behind it. A choice applies when it is tapped and goes back; if it can't be saved, it says
	so there and nothing changes. What is typed (the group's name) has Save.
-->
<script lang="ts">
	import { Switch } from '$lib/components/ui/switch';
	import { formatMoney } from '$lib/format';
	import { usePrefsController } from '$lib/format-context';
	import { historySettled } from '$lib/phone-history.svelte';
	import { focusFirst } from '$lib/phone-focus';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import type { Accent, UserPrefs } from '$lib/prefs';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import { withoutTransitions } from '$lib/theme';
	import type { PageData } from '../../../routes/settings/$types';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { data }: { data: PageData } = $props();
	const live = usePrefsController();
	const prefs = $derived(live?.current ?? data.prefs);
	const base = $derived(data.baseCurrency);
	const indian = $derived(prefs.numberSystem === 'indian');
	const like = $derived(base === 'INR' ? 'Like rupees' : `Like ${base}`);

	const THEMES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark'], ['black', 'Black']] as const;
	const ACCENTS: [Accent, string, string, string][] = [
		['ink', 'Ink', '#1f1f1f', '#f0f0f0'],
		['gold', 'Gold', '#966e00', '#966e00'],
		['blue', 'Blue', '#0078d4', '#0078d4'],
		['teal', 'Teal', '#038387', '#038387'],
		['lime', 'Lime', '#bdee63', '#bdee63']
	];
	const themeName = $derived(THEMES.find(([k]) => k === prefs.theme)?.[1] ?? 'System');
	// The person's own Windows colour is set on their computer; a phone shows Ink in its place.
	const accentName = $derived(prefs.accent === 'windows' ? 'Windows accent' : (ACCENTS.find(([k]) => k === prefs.accent)?.[1] ?? 'Ink'));

	const EXAMPLE = 12345678_00;
	const example = (western: boolean) => `${formatMoney(EXAMPLE, { western, currency: base })} or ${formatMoney(EXAMPLE, { western, compact: true, currency: base })}`;
	const foreign = $derived(base === 'USD' ? 'INR' : 'USD');
	const abroad = (western: boolean) => formatMoney(123456_00, { western, currency: foreign }).replace(/\.00$/u, '');
	const short = $derived(formatMoney(18_80_000_00, { compact: true, western: !indian, currency: base }));

	let view = $state<null | 'number' | 'foreign' | 'theme' | 'accent'>(null);
	/** The list last opened: it stays on the sheet while that slides away. */
	let shown = $state<typeof view>(null);
	const post = new PhonePost();
	function open(v: typeof view) {
		post.clear();
		view = shown = v;
	}
	/** Shown at once and saved; put back when it can't be. */
	async function choose(change: Partial<UserPrefs>) {
		const before = { ...prefs };
		const next = { ...before, ...change };
		show(next);
		const ok = change.accent
			? await accent(change.accent)
			: await post.send('/settings?/setDisplay', { numberSystem: next.numberSystem, compact: next.compact ? 'on' : 'off', foreignGrouping: next.foreignGrouping, theme: next.theme });
		if (!ok) return show(before);
		view = null;
		await historySettled();
		await refreshInPlace();
	}
	function show(p: UserPrefs) {
		live?.set(p);
		const root = document.documentElement;
		if (p.theme === (root.dataset.theme ?? 'system') && p.accent === (root.dataset.accent ?? 'ink')) return;
		withoutTransitions(() => {
			if (p.theme === 'system') delete root.dataset.theme;
			else root.dataset.theme = p.theme;
			if (p.accent === 'ink') delete root.dataset.accent;
			else root.dataset.accent = p.accent;
		});
	}
	async function accent(a: Accent): Promise<boolean> {
		const res = await fetch('/prefs/accent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accent: a }) }).catch(() => null);
		if (res?.ok) return true;
		post.problem = { title: 'Not saved', text: "this phone can't reach Miserly." };
		return false;
	}
	async function compact(on: boolean) {
		await choose({ compact: on });
		if (post.problem) phoneNotice.show("Not saved: this phone can't reach Miserly");
	}

	// ── the group's name ─────────────────────────────────────────────────────────
	const naming = new PhonePost();
	let nameOpen = $state(false);
	let name = $state('');
	let nameInput = $state<HTMLInputElement | null>(null);
	function rename() {
		name = data.circleName ?? '';
		naming.clear();
		nameOpen = true;
		focusFirst(() => nameInput);
	}
	async function saveName() {
		if (!(await naming.send('/settings?/setCircleName', { circleName: name.trim() }))) {
			const said = naming.data.circleNameError;
			if (typeof said === 'string') [naming.problem, naming.errors] = [null, { name: said }];
			return;
		}
		await refreshInPlace();
		nameOpen = false;
		phoneNotice.show('Group name saved');
	}

	const rate = $derived.by(() => {
		const first = data.rows.find((r) => r.rate !== null);
		if (data.rows.some((r) => r.rate === null)) return 'Rate needed';
		if (!first) return 'None';
		return `${formatMoney(100, { currency: first.currency, western: true }).replace(/\.00$/u, '')} is ${formatMoney(Math.round(first.rate! * 100), { currency: base, western: !indian })}`;
	});
</script>

<h1 class="sr-only">Settings</h1>
<div class="-mx-4 -mt-4">
	<PhoneGroup label="Only you" />
	<PhoneField label="Number format" value={indian ? '1,23,456.00' : '123,456.00'} num onclick={() => open('number')} />
	<PhoneField label="Amounts in other currencies" value={prefs.foreignGrouping === 'preference' ? like : 'Like that currency'} onclick={() => open('foreign')} />
	<PhoneField label={`Short amounts (${short}) in totals`}>{#snippet end()}<Switch checked={prefs.compact} onCheckedChange={(on) => void compact(on)} aria-label="Short amounts in totals" />{/snippet}</PhoneField>
	<PhoneField label="Theme" value={themeName} onclick={() => open('theme')} />
	<PhoneField label="Accent colour" value={accentName} onclick={() => open('accent')} />
	<PhoneGroup label={data.isAdmin ? 'Everyone in the group' : 'Currencies'} />
	{#if data.isAdmin}
		<PhoneField label="Group name" value={data.circleName ?? ''} placeholder="None" onclick={rename} />
		<PhoneField label="Members" value={String(data.members.length)} num href="/settings/members" />
	{/if}
	<PhoneField label="Currency rates" value={rate} num href="/settings/rates" />
	<PhoneField label="Currency for totals" value={base} still />
	<PhoneField label="Year starts in" value={data.yearStart === 1 ? 'January' : 'April'} still />
	<p class="px-4 pt-1.5 text-body text-text-muted">These two were chosen at set-up and can't be changed yet.</p>
	<PhoneGroup label="Your data" />
	<PhoneField label="Import from Actual Budget" href="/settings/import" />
	<PhoneField label="Last backup" value={data.backup.last ?? 'None yet'} num still error={data.backup.failed ?? undefined} />
</div>

<PhoneFull open={view !== null} onback={() => (view = null)}>
	{@const back = () => (view = null)}
	{#if shown === 'number'}
		<PhoneTop title="Number format" onback={back} />
		<PhoneOption label="Indian, lakh and crore" note={example(false)} on={indian} onclick={() => void choose({ numberSystem: 'indian' })} />
		<PhoneOption label="Western, thousand and million" note={example(true)} on={!indian} onclick={() => void choose({ numberSystem: 'western' })} />
	{:else if shown === 'foreign'}
		<PhoneTop title="Amounts in other currencies" onback={back} />
		<PhoneOption label={like} note={`Grouped as your number format is: ${abroad(!indian)}`} on={prefs.foreignGrouping === 'preference'} onclick={() => void choose({ foreignGrouping: 'preference' })} />
		<PhoneOption label="Like that currency" note={`Grouped as is usual for it: ${abroad(foreign !== 'INR')}`} on={prefs.foreignGrouping === 'native-locale'} onclick={() => void choose({ foreignGrouping: 'native-locale' })} />
	{:else if shown === 'theme'}
		<PhoneTop title="Theme" onback={back} />
		{#each THEMES as [k, label] (k)}<PhoneOption {label} on={prefs.theme === k} onclick={() => void choose({ theme: k })} />{/each}
		<p class="px-4 pt-1.5 text-body text-text-muted">System follows this phone.</p>
	{:else if shown === 'accent'}
		<PhoneTop title="Accent colour" onback={back} />
		{#each ACCENTS as [k, label, light, dark] (k)}
			<PhoneOption {label} on={prefs.accent === k} onclick={() => void choose({ accent: k })}>
				{#snippet lead()}<span class="size-6 flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(128,128,128,0.35)] dark:hidden" style="background:{light}" aria-hidden="true"></span><span class="hidden size-6 flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(128,128,128,0.35)] dark:block" style="background:{dark}" aria-hidden="true"></span>{/snippet}
			</PhoneOption>
		{/each}
		<p class="px-4 pt-1.5 text-body text-text-muted">Buttons, selection and links.</p>
	{/if}
	{#if post.problem}<p class="px-4 pt-3 text-body text-neg" role="alert">{post.problem.title}{post.problem.title.endsWith('.') ? '' : ':'} {post.problem.text}</p>{/if}
</PhoneFull>

<PhoneForm bind:open={nameOpen} title="Group name" onsave={() => void saveName()} dirty={name.trim() !== (data.circleName ?? '')} busy={naming.busy} problem={naming.problem} ask="The name stays as it was until you save.">
	<PhoneField label="Name" input="text" bind:value={name} bind:ref={nameInput} error={naming.errors.name} maxlength={TEXT_LIMITS.displayName} placeholder="e.g. The Sharma household" oninput={() => naming.clear('name')} onenter={() => void saveName()} />
	<p class="px-4 pt-1.5 text-body text-text-muted">Shown under each member's name in their menu. Leave it blank for none.</p>
</PhoneForm>
