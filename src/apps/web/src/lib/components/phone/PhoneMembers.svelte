<!-- PhoneMembers.svelte: who is in the group, for its admin (the set): each member's page, and adding one. -->
<script lang="ts">
	import { formatDate } from '$lib/dates';
	import { focusFirst } from '$lib/phone-focus';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';
	import PhoneOption from './PhoneOption.svelte';
	import PhonePerson from './PhonePerson.svelte';

	let { members }: { members: { id: string; username: string; displayName: string; role: string; lastActiveAt: string | null }[] } = $props();
	const when = (iso: string | null) => (!iso ? 'Never' : iso.slice(0, 10) === new Date().toLocaleDateString('en-CA') ? 'today' : formatDate(iso));
	const post = new PhonePost();
	let open = $state(false);
	let [username, display, password] = $state(['', '', '']);
	let input = $state<HTMLInputElement | null>(null);
	const dirty = $derived(username !== '' || display !== '' || password !== '');
	function add() {
		[username, display, password] = ['', '', ''];
		post.clear();
		open = true;
		focusFirst(() => input);
	}
	/** The action answers with one message; it goes under the field it is about. */
	function place() {
		const said = post.data.memberError;
		if (typeof said !== 'string') return;
		const low = said.toLowerCase();
		const field = low.includes('display name') ? 'display' : low.includes('password') || low.includes('characters') ? 'password' : low.includes('username') ? 'username' : null;
		if (field) [post.problem, post.errors] = [null, { [field]: said }];
		else post.problem = { title: 'Not added.', text: said };
	}
	async function save() {
		if (!username.trim()) return post.fail('username', 'Give them a username');
		if (!display.trim()) return post.fail('display', 'Give their name');
		if (!(await post.send('/settings?/addMember', { username, displayName: display, tempPassword: password }, [], 'Not added'))) return place();
		await refreshInPlace();
		open = false;
		phoneNotice.show(`Added ${display.trim()}`);
	}
</script>

<h1 class="sr-only">Members</h1>
<div class="-mx-4 -mt-4">
	{#each members as p (p.id)}
		<PhonePerson name={p.displayName} username={p.username} sub={`${p.role === 'admin' ? 'Admin' : 'Member'}, @${p.username}`} value="Last active" aside={when(p.lastActiveAt)} href={p.role === 'admin' ? undefined : `/settings/members/${p.id}`} />
	{/each}
	<PhoneOption add label="Add member" onclick={add} />
</div>

<PhoneForm bind:open title="Add member" onsave={() => void save()} {dirty} busy={post.busy} problem={post.problem} askTitle="Throw this away?" ask={`${display.trim() || username.trim() || 'The new member'} hasn't been added.`}>
	<PhoneField label="Username" input="username" bind:value={username} bind:ref={input} error={post.errors.username} maxlength={TEXT_LIMITS.username} placeholder="e.g. priya" enterkeyhint="next" oninput={() => post.clear('username')} />
	<PhoneField label="Display name" input="text" bind:value={display} error={post.errors.display} maxlength={TEXT_LIMITS.displayName} placeholder="e.g. Priya" enterkeyhint="next" oninput={() => post.clear('display')} />
	<PhoneField label="Temporary password" input="username" bind:value={password} error={post.errors.password} maxlength={TEXT_LIMITS.password} placeholder="10 or more" oninput={() => post.clear('password')} />
	<p class="px-4 pt-1.5 text-body text-text-muted">At least 10 characters, not the username. They sign in with these and then choose their own password. They see nothing of yours until you share it.</p>
</PhoneForm>
