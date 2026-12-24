<!--
	PhonePayees.svelte: Payees on a phone (the set): each with its usual category, how often and when it was
	last used; a tap opens it to rename, set the category, see its transactions or delete it. Holding one, or
	Select under the dots, merges or deletes several. The box at the bottom finds a payee here; the magnifier
	searches everything.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { Check, ChevronRight, Merge, Search, Trash2, X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { formatDay } from '$lib/dates';
	import { useMoney } from '$lib/format-context';
	import { keyboardEdge } from '$lib/keyboard-edge.svelte';
	import { bestMatches } from '$lib/match';
	import { mergeMoves } from '$lib/payee-merge';
	import { backCloses, historySettled } from '$lib/phone-history.svelte';
	import { focusFirst } from '$lib/phone-focus';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { onPageAct } from '$lib/phone-page';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { phoneSelect } from '$lib/phone-select.svelte';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import type { PageData } from '../../../routes/payees/$types';
	import PhoneAsk from './PhoneAsk.svelte';
	import PhoneEmpty from './PhoneEmpty.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhonePick, { type PickGroup } from './PhonePick.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { data }: { data: PageData } = $props();
	const m = useMoney();
	type Payee = PageData['payees'][number];
	const byId = $derived(new Map(data.payees.map((p) => [p.id, p])));

	// ── finding one ──────────────────────────────────────────────────────────────
	let typed = $state('');
	let finding = $state(false);
	let box = $state<HTMLInputElement | null>(null);
	const edge = keyboardEdge(() => finding);
	const shown = $derived(typed.trim() === '' ? data.payees : data.payees.filter((p) => p.displayName.toLowerCase().includes(typed.trim().toLowerCase())));
	const today = () => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	/** "Last 21 Sep", "Last today". */
	const last = (p: Payee) => (p.lastUsedAt ? `Last ${formatDay(p.lastUsedAt.slice(0, 10), today()).replace(/^\w+, /u, '').replace('Today', 'today')}` : 'Never used');
	const entries = (n: number) => `${m.count(n)} ${n === 1 ? 'entry' : 'entries'}`;
	const txs = (n: number) => `${m.count(n)} ${n === 1 ? 'transaction' : 'transactions'}`;

	// ── one payee ────────────────────────────────────────────────────────────────
	const post = new PhonePost();
	let open = $state(false);
	let id = $state('');
	let view = $state<'form' | 'category'>('form');
	let [name, category] = $state(['', '']);
	let was = $state.raw({ name: '', category: '' });
	let asking = $state(false);
	let nameInput = $state<HTMLInputElement | null>(null);
	const one = $derived(byId.get(id));
	const dirty = $derived(name !== was.name || category !== was.category);
	const cats = $derived(data.categoryGroups.flatMap((g) => g.categories));
	const catName = $derived(cats.find((c) => c.id === category)?.name ?? (category === '' ? '' : (one?.rememberedCategoryName ?? '')));
	function start(p: Payee | null) {
		was = { name: p?.displayName ?? '', category: p?.rememberedCategoryId ?? '' };
		[id, name, category, view] = [p?.id ?? '', was.name, was.category, 'form'];
		post.clear();
		open = true;
		if (!p) focusFirst(() => nameInput);
	}
	async function seeRows(payee: string) {
		open = false;
		await historySettled();
		await goto(`/transactions?${new URLSearchParams({ payee })}`);
	}
	async function done(said: string) {
		await refreshInPlace();
		open = false;
		phoneNotice.show(said);
	}
	async function save() {
		if (name.trim() === '') return post.fail('displayName', 'Give the payee a name');
		if (!id) {
			if (await post.send('/payees?/create', { displayName: name.trim(), categoryId: category }, ['displayName'])) await done(`Added ${name.trim()}`);
			return;
		}
		if (!dirty) return void (open = false);
		if (name.trim() !== was.name && !(await post.send('/payees?/rename', { id, displayName: name.trim() }, ['displayName']))) return;
		was = { ...was, name };
		if (category !== was.category && !(await post.send('/payees?/setCategory', { id, categoryId: category }))) return;
		await done(`Saved ${name.trim()}`);
	}
	async function remove() {
		asking = false;
		await historySettled();
		if (await post.send('/payees?/delete', { id }, [], 'Not deleted')) await done(`Deleted ${was.name}`);
	}
	const categoryGroups = (t: string): PickGroup[] => {
		const item = (c: { id: string; name: string }) => ({ key: c.id, label: c.name, on: c.id === category });
		return t ? [{ items: bestMatches(cats, (c) => c.name, t).map(item) }] : [{ items: [{ key: '', label: 'None', on: category === '' }] }, ...data.categoryGroups.map((g) => ({ heading: g.name, items: g.categories.map(item) }))];
	};

	// ── several: merge, delete ───────────────────────────────────────────────────
	backCloses(() => phoneSelect.on, () => phoneSelect.stop());
	onDestroy(() => phoneSelect.stop());
	let merging = $state<null | 'list' | 'any'>(null);
	let target = $state('');
	let [askMerge, askDelete] = $state([false, false]);
	const picked = $derived([...phoneSelect.ids].flatMap((x) => byId.get(x) ?? []));
	const moving = $derived(mergeMoves([...phoneSelect.ids], target).flatMap((x) => byId.get(x) ?? []));
	const sum = (list: Payee[]) => list.reduce((n, p) => n + p.txnCount, 0);
	onPageAct({ payee: () => start(null), select: () => phoneSelect.start() });
	$effect(() => {
		phoneSelect.buttons = [
			{ label: 'Merge', icon: Merge, run: () => (merging = phoneSelect.count > 1 ? 'list' : 'any') },
			{ label: 'Delete', icon: Trash2, danger: true, run: () => (askDelete = true) }
		];
		phoneSelect.dots = [];
	});
	$effect(() => {
		phoneSelect.full = shown.length > 0 && shown.every((p) => phoneSelect.ids.has(p.id));
		phoneSelect.all = () => (phoneSelect.ids = phoneSelect.full ? new Set() : new Set(shown.map((p) => p.id)));
	});
	const anyPayee = (t: string): PickGroup[] => [{ items: (t ? bestMatches(data.payees, (p) => p.displayName, t) : data.payees).filter((p) => phoneSelect.count > 1 || !phoneSelect.ids.has(p.id)).map((p) => ({ key: p.id, label: p.displayName, note: p.rememberedCategoryName ?? undefined })) }];
	async function into(x: string) {
		[target, merging] = [x, null];
		await historySettled();
		askMerge = true;
	}
	async function finish(said: string) {
		phoneSelect.stop();
		await refreshInPlace();
		phoneNotice.show(said);
	}
	async function several(run: () => Promise<string | null>) {
		await historySettled();
		phoneSelect.busy = true;
		const said = await run();
		phoneSelect.busy = false;
		if (said) await finish(said);
		else phoneNotice.show(`${post.problem?.title ?? 'Not done.'} ${post.problem?.text ?? 'Try again.'}`);
	}
	function merge() {
		askMerge = false;
		const [n, name] = [moving.length, byId.get(target)?.displayName ?? ''];
		void several(async () => ((await post.send('/payees?/merge', [['targetId', target], ...moving.map((p) => ['loserIds', p.id] as const)], [], 'Not merged')) ? `Merged ${n === 1 ? moving[0]!.displayName : `${m.count(n)} payees`} into ${name}` : null));
	}
	function deleteAll() {
		askDelete = false;
		const list = picked;
		void several(async () => {
			for (const p of list) if (!(await post.send('/payees?/delete', { id: p.id }, [], 'Not deleted'))) return null;
			return `Deleted ${list.length === 1 ? list[0]!.displayName : `${m.count(list.length)} payees`}`;
		});
	}

	// ── holding a row ────────────────────────────────────────────────────────────
	let hold: ReturnType<typeof setTimeout> | undefined;
	let held = false;
	let at = { x: 0, y: 0 };
	function down(e: PointerEvent, p: Payee) {
		held = false;
		at = { x: e.clientX, y: e.clientY };
		clearTimeout(hold);
		if (phoneSelect.on || e.button !== 0) return;
		hold = setTimeout(() => {
			held = true;
			navigator.vibrate?.(15);
			phoneSelect.start(p.id);
		}, 500);
	}
	const moved = (e: PointerEvent) => (Math.abs(e.clientX - at.x) > 8 || Math.abs(e.clientY - at.y) > 8) && clearTimeout(hold);
	const tap = (p: Payee) => (held ? (held = false) : phoneSelect.on ? phoneSelect.toggle(p.id) : start(p));
</script>

<h1 class="sr-only">Payees</h1>
{#if data.payees.length === 0}
	<PhoneEmpty icon="payees" title="No payees yet" text="Payees are added when you enter a transaction." quiet action={{ label: 'Add payee', run: () => start(null) }} />
{:else}
	<ul class="-mx-4 -mt-4">
		{#each shown as p (p.id)}
			{@const on = phoneSelect.on && phoneSelect.ids.has(p.id)}
			<li class="border-b border-divider [contain-intrinsic-size:auto_57px] [content-visibility:auto] {on ? 'bg-brand-weak' : ''}">
				<button
					type="button"
					data-payee={p.id}
					role={phoneSelect.on ? 'checkbox' : undefined}
					aria-checked={phoneSelect.on ? on : undefined}
					onpointerdown={(e) => down(e, p)}
					onpointermove={moved}
					onpointerup={() => clearTimeout(hold)}
					onpointercancel={() => clearTimeout(hold)}
					oncontextmenu={(e) => e.preventDefault()}
					onclick={() => tap(p)}
					class="flex min-h-14 w-full touch-pan-y items-center gap-3 px-4 py-1.5 text-left select-none [-webkit-touch-callout:none] active:bg-control-hover"
				>
					{#if phoneSelect.on}<span class="mx-0.5 grid size-5 flex-none place-items-center rounded-control border {on ? 'border-transparent bg-primary text-primary-foreground' : 'border-text-muted'}" aria-hidden="true">{#if on}<Check size={14} strokeWidth={2.5} />{/if}</span>{/if}
					<span class="min-w-0 flex-1"><span class="block truncate text-touch">{p.displayName}</span><span class="block truncate text-body text-text-muted">{p.rememberedCategoryName ?? 'No default category'}</span></span>
					<span class="flex-none text-right"><span class="num block text-touch">{entries(p.txnCount)}</span><span class="block text-body text-text-muted">{last(p)}</span></span>
					{#if !phoneSelect.on}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />{/if}
				</button>
			</li>
		{/each}
	</ul>
	{#if shown.length === 0}<p class="py-3 text-touch text-text-muted" role="status">No payee matches “{typed.trim()}”.</p>{/if}
	{#if !phoneSelect.on}
		<!-- Above the bar; on an iPhone the keyboard covers both, so it climbs onto it. -->
		<form class="sticky -mx-4 mt-6 -mb-6 border-t border-divider bg-ground px-3 py-2" style="bottom:calc(-1.5rem + {Math.max(0, edge.bottom - 64)}px)" onsubmit={(e) => { e.preventDefault(); box?.blur(); }}>
			<label class="flex h-11 items-center gap-2 rounded-control border border-border border-b-text-muted bg-surface pl-3 text-text-muted focus-within:border-b-2 focus-within:border-b-brand">
				<Search size={20} class="flex-none" aria-hidden="true" />
				<input bind:this={box} bind:value={typed} onfocus={() => (finding = true)} onblur={() => (finding = false)} type="text" aria-label="Search payees" placeholder="Search payees" autocomplete="off" enterkeyhint="search" class="h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-text-muted" />
				{#if typed}<button type="button" aria-label="Clear" class="grid size-11 flex-none place-items-center" onclick={() => { typed = ''; box?.focus(); }}><X size={20} aria-hidden="true" /></button>{/if}
			</label>
		</form>
	{/if}
{/if}

<PhoneForm bind:open title={id ? 'Edit payee' : 'Add payee'} onsave={() => void save()} {dirty} busy={post.busy} problem={post.problem} askTitle={id ? 'Throw this change away?' : 'Throw this away?'} ask={id ? `${was.name} stays as it was until you save.` : `${name.trim() || 'The new payee'} hasn't been added.`} inside={view !== 'form'} onleave={() => (view = 'form')}>
	<PhoneField label="Name" input="text" bind:value={name} bind:ref={nameInput} error={post.errors.displayName} maxlength={TEXT_LIMITS.payee} placeholder="e.g. Blue Tokai" oninput={() => post.clear('displayName')} />
	<PhoneField label="Default category" value={catName} placeholder="None" onclick={() => (view = 'category')} />
	{#if one && !dirty}
		{#if one.txnCount > 0}<PhoneField label="Transactions" value={m.count(one.txnCount)} num onclick={() => void seeRows(one.displayName)} />{/if}
		<div class="px-4 pt-4"><Button variant="outline" class="h-12 w-full text-neg" onclick={() => (asking = true)}><Trash2 class="size-5" aria-hidden="true" />Delete</Button></div>
	{/if}
	{#snippet page()}<PhonePick title="Default category" placeholder="Search categories" groups={categoryGroups} onback={() => (view = 'form')} onpick={(k) => { category = k; view = 'form'; }} />{/snippet}
</PhoneForm>
<PhoneAsk bind:open={asking} title={`Delete the payee ${was.name}?`} yes="Delete" no="Keep it" onyes={() => void remove()}>The payee is deleted permanently.{#if one && one.txnCount > 0}{' '}Its {txs(one.txnCount)} {one.txnCount === 1 ? 'stays' : 'stay'}, with no payee.{/if}</PhoneAsk>

<PhoneFull open={merging !== null} onback={() => (merging = merging === 'any' && phoneSelect.count > 1 ? 'list' : null)}>
	{#if merging === 'any'}
		<PhonePick title="Merge into" placeholder="Search payees" groups={anyPayee} first={phoneSelect.count < 2} onback={() => (merging = phoneSelect.count > 1 ? 'list' : null)} onpick={(k) => void into(k)} />
	{:else}
		<PhoneTop title="Merge into" oncancel={() => (merging = null)} />
		<div class="min-h-0 flex-1 overflow-y-auto">
			<PhoneGroup label="Keep this one" />
			{#each picked as p (p.id)}<PhoneOption label={p.displayName} note={p.rememberedCategoryName ?? 'No default category'} value={entries(p.txnCount)} strong onclick={() => void into(p.id)} />{/each}
			<PhoneOption label="Another payee" opens onclick={() => (merging = 'any')} />
		</div>
	{/if}
</PhoneFull>
<PhoneAsk bind:open={askMerge} title={`Merge ${moving.length === 1 ? '1 payee' : `${m.count(moving.length)} payees`} into ${byId.get(target)?.displayName ?? ''}?`} yes="Merge" danger={false} onyes={merge}>{moving.length === 1 ? 'Its' : 'Their'} {txs(sum(moving))} {sum(moving) === 1 ? 'moves' : 'move'} to {byId.get(target)?.displayName} and {moving.length === 1 ? `${moving[0]!.displayName} is` : 'the merged payees are'} deleted permanently. This can't be undone.</PhoneAsk>
<PhoneAsk bind:open={askDelete} title={picked.length === 1 ? `Delete the payee ${picked[0]!.displayName}?` : `Delete ${m.count(picked.length)} payees?`} yes="Delete" no={picked.length === 1 ? 'Keep it' : 'Keep them'} onyes={deleteAll}>{picked.length === 1 ? 'The payee is' : 'They are'} deleted permanently.{#if sum(picked) > 0}{' '}{picked.length === 1 ? 'Its' : 'Their'} {txs(sum(picked))} {sum(picked) === 1 ? 'stays' : 'stay'}, with no payee.{/if}</PhoneAsk>
