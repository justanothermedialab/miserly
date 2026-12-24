<!--
	PhoneShare.svelte: who sees an account and each one's part of it, on a phone (the set, H2). Its owner
	shares it, sets the split from a date and stops sharing; anyone else only sees who has it. It posts to
	the window's own actions.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { Info } from '@lucide/svelte';
	import { page } from '$app/state';
	import { Button } from '$lib/components/ui/button';
	import { formatDate } from '$lib/dates';
	import { formatShare } from '$lib/format';
	import { historySettled } from '$lib/phone-history.svelte';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { BEFORE_SHARING, restOf, shareQuestion, sharedNow, stopQuestion } from '$lib/share-words';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import type { PageData } from '../../../routes/accounts/[id]/$types';
	import PhoneAsk from './PhoneAsk.svelte';
	import PhoneDate from './PhoneDate.svelte';
	import PhoneEmpty from './PhoneEmpty.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhonePerson from './PhonePerson.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { open = $bindable(false), data }: { open?: boolean; data: PageData } = $props();
	const account = $derived(data.view.account);
	const me = $derived(page.data.user as { id: string; role?: string } | null);
	const holders = $derived(data.holders);
	const shared = $derived(holders.length > 1);
	const shareable = $derived(data.circleMembers.filter((c) => !holders.some((h) => h.userId === c.id)));
	const today = $derived(data.view.todayDate);
	/** Someone added after the split was stated has no part of it yet. */
	const zero = $derived(data.split.statedFrom === null ? [] : holders.filter((h) => h.shareBp === 0));

	const post = new PhonePost();
	const doing = new PhonePost();
	let view = $state<null | 'date' | 'people'>(null);
	let typed = $state<Record<string, string>>({});
	let from = $state('');
	/** The part typed last: what is wrong with the sum is said under it. */
	let last = $state('');
	let person = $state.raw<{ id: string; name: string; keeps: boolean } | null>(null);
	let [askShare, askStop] = $state([false, false]);
	$effect(() => {
		if (!open) return;
		untrack(fresh);
	});
	function fresh() {
		[typed, from, last, view] = [{}, today, '', null];
		post.clear();
		doing.clear();
	}
	const partOf = (h: { userId: string; shareBp: number }) => typed[h.userId] ?? String(h.shareBp / 100);
	const dirty = $derived(holders.some((h) => partOf(h).trim() !== String(h.shareBp / 100)) || (from !== '' && from !== today));

	async function save() {
		if (!dirty) return void (open = false);
		const parts = holders.map((h) => ({ h, text: partOf(h).trim().replace(/%$/u, '').trim() }));
		const odd = parts.find((p) => !/^\d{1,3}(\.\d{1,2})?$/u.test(p.text));
		if (odd) {
			last = odd.h.userId;
			return post.fail('split', 'Type a percentage, like 50 or 33.33');
		}
		const total = parts.reduce((s, p) => s + Math.round(Number(p.text) * 100), 0);
		if (total !== 10_000) return post.fail('split', `The parts add up to ${total / 100}%, not 100%`);
		if (!(await post.send(`/accounts/${account.id}?/setShares`, { from, ...Object.fromEntries(parts.map((p) => [`share_${p.h.userId}`, p.text])) }, ['split', 'from']))) return;
		await refreshInPlace();
		open = false;
		phoneNotice.show('Split saved');
	}
	async function change(what: 'shareMember' | 'unshareMember') {
		[askShare, askStop] = [false, false];
		await historySettled();
		const p = person!;
		const stop = what === 'unshareMember';
		if (!(await doing.send(`/accounts/${account.id}?/${what}`, { targetUserId: p.id }, [], stop ? 'Still shared' : 'Not shared'))) return;
		await refreshInPlace();
		fresh();
		if (stop && holders.length < 2) open = false;
		phoneNotice.show(stop ? `Stopped sharing with ${p.name}` : sharedNow(p.name, { people: holders.length, stated }));
	}
	const stated = $derived(data.split.statedFrom !== null);
	const start = (id: string, name: string, which: 'share' | 'stop', keeps = false) => {
		person = { id, name, keeps };
		doing.clear();
		if (which === 'share') askShare = true;
		else askStop = true;
	};
	const nameOf = (h: { userId: string; displayName: string; isOwner: boolean }) => `${h.displayName}${h.isOwner ? ', owner' : h.userId === me?.id ? ', you' : ''}`;
	const problem = $derived(doing.problem ?? post.problem);
</script>

{#snippet people()}
	{#each shareable as p (p.id)}<PhonePerson name={p.displayName} username={p.username} sub={`@${p.username}`} onclick={() => start(p.id, p.displayName, 'share')} />{/each}
{/snippet}
{#snippet wrong()}
	{#if doing.problem}<p class="px-4 pt-3 text-body text-neg" role="alert">{doing.problem.title} {doing.problem.text}</p>{/if}
{/snippet}

<PhoneForm
	bind:open
	title={data.isOwner ? `Share ${account.name}` : 'Shared'}
	save={data.isOwner && shared ? 'Save' : null}
	cancel={!data.isOwner ? 'Close' : shared && !dirty ? 'Done' : 'Cancel'}
	onsave={() => void save()}
	dirty={data.isOwner && shared && dirty}
	busy={post.busy || doing.busy}
	{problem}
	ask="The split stays as it was until you save."
	inside={view !== null}
	onleave={() => (view = null)}
>
	{#if !data.isOwner}
		{#each holders as h (h.userId)}<PhoneField label={nameOf(h)} value={formatShare(h.shareBp)} num still />{/each}
		<p class="px-4 pt-1.5 text-body text-text-muted">Only {holders.find((h) => h.isOwner)?.displayName ?? 'its owner'}, who owns this account, can change who sees it and the split.</p>
	{:else if shared}
		{#if zero.length > 0}<p class="flex items-start gap-2.5 bg-warn-weak px-4 py-2.5"><Info size={20} class="flex-none text-warn" aria-hidden="true" /><span>{zero.map((h) => h.displayName).join(' and ')} {zero.length === 1 ? 'has' : 'have'} 0%. Set the split.</span></p>{/if}
		<PhoneGroup label="Each one's part" />
		{#each holders as h, i (h.userId)}
			<PhoneField
				label={nameOf(h)}
				input="decimal"
				unit="%"
				maxlength={6}
				bind:value={() => partOf(h), (v) => (typed[h.userId] = v)}
				error={post.errors.split && (last ? last === h.userId : i === holders.length - 1) ? post.errors.split : undefined}
				oninput={() => {
					last = h.userId;
					post.clear('split');
					const [other, rest] = [holders.length === 2 ? holders.find((x) => x.userId !== h.userId) : undefined, restOf(partOf(h))];
					if (other && rest !== null) typed[other.userId] = rest;
				}}
			/>
		{/each}
		<PhoneField label="Starts on" value={formatDate(from || today)} error={post.errors.from} onclick={() => (view = 'date')} />
		<p class="px-4 pt-1.5 text-body text-text-muted">Earlier dates keep the split they had.</p>
		{#if !dirty}
			<PhoneGroup label="People" />
			{#if shareable.length > 0}<PhoneOption add label="Share with someone else" onclick={() => (view = 'people')} />
			{:else}<p class="px-4 text-body text-text-muted">Everyone in your group already has access.</p>{/if}
			<div class="flex flex-col gap-2 px-4 pt-4">
				{#each holders.filter((h) => !h.isOwner) as h (h.userId)}<Button variant="outline" class="h-12 w-full text-neg" disabled={doing.busy} onclick={() => start(h.userId, h.displayName, 'stop', h.keeps)}>Stop sharing with {h.displayName}</Button>{/each}
			</div>
		{/if}
	{:else if shareable.length > 0}
		<p class="px-4 pt-3 text-body">{BEFORE_SHARING}</p>
		<PhoneGroup label="Share with" />
		{@render people()}
		{@render wrong()}
	{:else}
		<div class="px-4">
			{#if me?.role === 'admin'}<PhoneEmpty icon="share" title="No one to share with yet" text="Add a member first, in Settings." quiet action={{ label: 'Add a member', href: '/settings/members' }} />
			{:else}<PhoneEmpty icon="share" title="No one to share with yet" text="Your group's admin can add a member in Settings." />{/if}
		</div>
	{/if}

	{#snippet page()}
		{#if view === 'date'}
			<PhoneDate title="Starts on" value={from} todayIso={today} onback={() => (view = null)} onpick={(iso) => { from = iso; post.clear(); view = null; }} />
		{:else}
			<PhoneTop title="Share with someone else" onback={() => (view = null)} />
			<div class="min-h-0 flex-1 overflow-y-auto">{@render people()}{@render wrong()}</div>
		{/if}
	{/snippet}
</PhoneForm>

<PhoneAsk bind:open={askShare} title={`Share ${account.name} with ${person?.name}?`} yes="Share" danger={false} onyes={() => void change('shareMember')}>{person ? shareQuestion(person.name, { people: holders.length + 1, stated }) : ''}</PhoneAsk>
<PhoneAsk bind:open={askStop} title={`Stop sharing with ${person?.name}?`} yes="Stop sharing" no="Keep sharing" onyes={() => void change('unshareMember')}>{person ? stopQuestion(person.name, person.keeps) : ''}</PhoneAsk>
