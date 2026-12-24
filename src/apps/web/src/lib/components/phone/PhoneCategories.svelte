<!--
	PhoneCategories.svelte: Categories on a phone (the set): every group, its heading opening the group, and
	its categories, each opening its own sheet. What the window does from a menu (rename, what a group counts
	as, hide, delete) is in those sheets; Add and Show hidden are under the dots too.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import { historySettled } from '$lib/phone-history.svelte';
	import { focusFirst } from '$lib/phone-focus';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { onPageAct } from '$lib/phone-page';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import type { PageData } from '../../../routes/categories/$types';
	import PhoneAsk from './PhoneAsk.svelte';
	import PhoneEmpty from './PhoneEmpty.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneGroup from './PhoneGroup.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhonePick from './PhonePick.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let { data }: { data: PageData } = $props();
	type Group = PageData['tree'][number];
	type Category = Group['categories'][number];

	const KINDS = [
		['income', 'Income', 'What you earn'],
		['spending', 'Spending', 'What you spend'],
		['investments', 'Invested', 'Money put in investments: in neither income nor spending'],
		['neutral', 'Not in reports', 'Left out of every report']
	] as const;
	const kindName = (k: string) => KINDS.find(([x]) => x === k)?.[1] ?? k;

	const post = new PhonePost();
	let open = $state(false);
	/** What the sheet is about; `id` empty for a new one. */
	let what = $state<'category' | 'group'>('category');
	let id = $state('');
	let view = $state<'form' | 'group' | 'kind' | 'delete' | 'target'>('form');
	let [name, group, kind, target] = $state(['', '', 'spending', '']);
	let [hidden, returns] = $state([false, false]);
	let was = $state.raw({ name: '', group: '', kind: 'spending', hidden: false, returns: false });
	let nameInput = $state<HTMLInputElement | null>(null);
	let askGroup = $state(false);
	const dirty = $derived(name !== was.name || group !== was.group || kind !== was.kind || hidden !== was.hidden || returns !== was.returns);
	const groupName = (gid: string) => data.tree.find((g) => g.id === gid)?.name ?? '';
	const visible = $derived(data.tree.filter((g) => !g.hidden));

	function start(of: 'category' | 'group', row: { id: string } | null, now: typeof was) {
		[what, id, was, view, target] = [of, row?.id ?? '', now, 'form', ''];
		[name, group, kind, hidden, returns] = [now.name, now.group, now.kind, now.hidden, now.returns];
		post.clear();
		open = true;
		if (!row) focusFirst(() => nameInput);
	}
	const editCategory = (g: Group, c: Category) => start('category', c, { name: c.name, group: g.id, kind: '', hidden: c.hidden, returns: c.countsAsReturn });
	const editGroup = (g: Group) => start('group', g, { name: g.name, group: '', kind: g.kind, hidden: g.hidden, returns: false });
	const newCategory = (gid?: string) => start('category', null, { name: '', group: gid ?? visible.find((g) => g.kind === 'spending')?.id ?? visible[0]?.id ?? '', kind: '', hidden: false, returns: false });
	const newGroup = () => start('group', null, { name: '', group: '', kind: 'spending', hidden: false, returns: false });
	onPageAct({ category: () => newCategory(), group: newGroup, hidden: () => void goto(data.includeHidden ? '/categories' : '/categories?hidden=1', { replaceState: true, noScroll: true }) });

	async function done(said: string) {
		await refreshInPlace();
		open = false;
		phoneNotice.show(said);
	}
	const send = (action: string, body: Record<string, string>) => post.send(`/categories?/${action}`, body, ['name']);
	async function save() {
		if (name.trim() === '') return post.fail('name', what === 'group' ? 'Give the group a name' : 'Give the category a name');
		if (id && !dirty) return void (open = false);
		if (what === 'category') {
			const ok = id
				? await send('editCategory', { id, name, newGroupId: group, ...(hidden ? { hidden: 'on' } : {}), countsAsReturnShown: '1', ...(returns ? { countsAsReturn: 'on' } : {}) })
				: await send('createCategory', { name, groupId: group });
			if (ok) await done(`${id ? 'Saved' : 'Added'} ${name.trim()}`);
			return;
		}
		if (!id) {
			if (await send('createGroup', { name, kind })) await done(`Added ${name.trim()}`);
			return;
		}
		// Three things of the window's menu, saved in order; what is saved already isn't asked for again.
		if (name !== was.name && !(await send('renameGroup', { id, name }))) return;
		was = { ...was, name };
		if (kind !== was.kind && !(await send('setGroupKind', { id, kind }))) return;
		was = { ...was, kind };
		if (hidden !== was.hidden && !(await send(hidden ? 'hideGroup' : 'unhideGroup', { id }))) return;
		await done(`Saved ${name.trim()}`);
	}
	async function remove() {
		if (await post.send('/categories?/deleteCategory', { id, reassignToId: target }, [], 'Not deleted')) await done(`Deleted ${was.name}`);
	}
	async function removeGroup() {
		askGroup = false;
		await historySettled();
		if (await post.send('/categories?/deleteGroup', { id }, [], 'Not deleted')) await done(`Deleted ${was.name}`);
	}
	const targets = (typed: string) => {
		const list = data.allCategories.filter((c) => c.id !== id && (typed === '' || c.name.toLowerCase().includes(typed.toLowerCase())));
		const groups = [...new Set(list.map((c) => c.groupName))];
		return [...(typed ? [] : [{ items: [{ key: '', label: 'Uncategorized', on: target === '' }] }]), ...groups.map((g) => ({ heading: g, items: list.filter((c) => c.groupName === g).map((c) => ({ key: c.id, label: c.name, on: c.id === target })) }))];
	};
</script>

<h1 class="sr-only">Categories</h1>
{#if data.tree.length === 0}
	<PhoneEmpty icon="categories" title="No categories yet" text="Start with a group, like Essentials." quiet action={{ label: 'Add group', run: newGroup }} />
{:else}
	<div class="-mx-4 -mt-4">
		{#each data.tree as g (g.id)}
			<PhoneGroup label={g.name} value={[g.kind === g.name.toLowerCase() ? '' : kindName(g.kind), g.hidden ? 'Hidden' : ''].filter(Boolean).join(', ') || undefined} spoken={`${g.name}, ${kindName(g.kind)}${g.hidden ? ', hidden' : ''}: edit the group`} onclick={() => editGroup(g)} />
			{#each g.categories as c (c.id)}<PhoneOption label={c.name} value={c.hidden ? 'Hidden' : undefined} opens onclick={() => editCategory(g, c)} />{/each}
		{/each}
		<PhoneOption add label="Add category" onclick={() => newCategory()} />
		<PhoneOption add label="Add group" onclick={newGroup} />
	</div>
{/if}

<PhoneForm
	bind:open
	title={`${id ? 'Edit' : 'Add'} ${what}`}
	onsave={() => void save()}
	{dirty}
	busy={post.busy}
	problem={post.problem}
	askTitle={id ? 'Throw this change away?' : 'Throw this away?'}
	ask={id ? `${was.name} stays as it was until you save.` : `${name.trim() || `The new ${what}`} hasn't been added.`}
	inside={view !== 'form'}
	onleave={() => (view = view === 'target' ? 'delete' : 'form')}
>
	<PhoneField label="Name" input="text" bind:value={name} bind:ref={nameInput} error={post.errors.name} maxlength={TEXT_LIMITS.name} placeholder={what === 'group' ? 'e.g. Travel' : 'e.g. Fuel'} oninput={() => post.clear('name')} />
	{#if what === 'category'}
		<PhoneField label="Group" value={groupName(group)} onclick={() => (view = 'group')} />
		{#if id}
			<PhoneField label="Hide this category" note="Its transactions keep it">{#snippet end()}<Switch bind:checked={hidden} aria-label="Hide this category" />{/snippet}</PhoneField>
			<PhoneField label="Counts as return" note="On an investment, money in with this category is growth, not money you put in">{#snippet end()}<Switch bind:checked={returns} aria-label="Counts as return (gain or loss)" />{/snippet}</PhoneField>
			{#if data.shared}<p class="px-4 pt-1.5 text-body text-text-muted">Everyone in your group uses this category.</p>{/if}
			{#if !dirty}<div class="px-4 pt-4"><Button variant="outline" class="h-12 w-full text-neg" onclick={() => { post.clear(); view = 'delete'; }}><Trash2 class="size-5" aria-hidden="true" />Delete</Button></div>{/if}
		{/if}
	{:else}
		<PhoneField label="Counts as" value={kindName(kind)} onclick={() => (view = 'kind')} />
		{#if id}
			<PhoneField label="Hide this group">{#snippet end()}<Switch bind:checked={hidden} aria-label="Hide this group" />{/snippet}</PhoneField>
			{#if !dirty}
				{#if !was.hidden}<PhoneOption add label={`Add category to ${was.name}`} onclick={() => newCategory(id)} />{/if}
				<div class="px-4 pt-4"><Button variant="outline" class="h-12 w-full text-neg" onclick={() => (askGroup = true)}><Trash2 class="size-5" aria-hidden="true" />Delete</Button></div>
			{/if}
		{/if}
	{/if}
	{#snippet page()}
		{#if view === 'group'}
			<PhoneTop title="Group" onback={() => (view = 'form')} />
			<div class="min-h-0 flex-1 overflow-y-auto">{#each id ? data.tree : visible as g (g.id)}<PhoneOption label={g.name} on={g.id === group} onclick={() => { group = g.id; view = 'form'; }} />{/each}</div>
		{:else if view === 'kind'}
			<PhoneTop title="Counts as" onback={() => (view = 'form')} />
			{#each KINDS as [k, l, note] (k)}<PhoneOption label={l} {note} on={k === kind} onclick={() => { kind = k; view = 'form'; }} />{/each}
		{:else if view === 'target'}
			<PhonePick title="Move them to" placeholder="Search categories" groups={targets} onback={() => (view = 'delete')} onpick={(k) => { target = k; view = 'delete'; }} />
		{:else}
			<PhoneTop title={`Delete ${was.name}`} oncancel={() => (view = 'form')} />
			<div class="min-h-0 flex-1 overflow-y-auto">
				<p class="px-4 pt-3 pb-3 text-body">{#if data.shared}Everyone in your group uses this category. Its transactions, including other members', move to the category you pick, and it is deleted permanently.{:else}Its transactions move to the category you pick, and it is deleted permanently.{/if}</p>
				<PhoneField label="Move them to" value={data.allCategories.find((c) => c.id === target)?.name ?? 'Uncategorized'} onclick={() => (view = 'target')} />
				{#if post.problem}<p class="px-4 pt-3 text-body text-neg" role="alert">{post.problem.title} {post.problem.text}</p>{/if}
				<div class="px-4 pt-4"><Button variant="outline" class="h-12 w-full text-neg" disabled={post.busy} onclick={() => void remove()}><Trash2 class="size-5" aria-hidden="true" />Delete</Button></div>
			</div>
		{/if}
	{/snippet}
</PhoneForm>

<PhoneAsk bind:open={askGroup} title={`Delete the group ${was.name}?`} yes="Delete" no="Keep it" onyes={() => void removeGroup()}>The group and any hidden categories in it are deleted permanently. A group that still has visible categories can't be deleted; move or delete them first.</PhoneAsk>
