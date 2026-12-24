<!-- PhoneMember.svelte: one member, for the admin (the set): reset their password, or remove them; what stops a removal is said on the page. -->
<script lang="ts">
	import { CircleAlert, KeyRound } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import { formatDate } from '$lib/dates';
	import { historySettled } from '$lib/phone-history.svelte';
	import { focusFirst } from '$lib/phone-focus';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { PhonePost } from '$lib/phone-post.svelte';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import PhoneAsk from './PhoneAsk.svelte';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';

	let { member }: { member: { id: string; username: string; displayName: string; role: string; lastActiveAt: string | null } } = $props();
	const post = new PhonePost();
	const removing = new PhonePost();
	let [open, asking] = $state([false, false]);
	let password = $state('');
	let input = $state<HTMLInputElement | null>(null);
	let blocked = $state<string | null>(null);
	function reset() {
		password = '';
		post.clear();
		open = true;
		focusFirst(() => input);
	}
	async function save() {
		if (await post.send('/settings?/resetPassword', { targetUserId: member.id, tempPassword: password })) {
			open = false;
			await historySettled();
			phoneNotice.show(`Password reset. ${member.displayName} chooses a new one at the next sign-in`);
		} else if (typeof post.data.memberError === 'string') [post.problem, post.errors] = [null, { password: post.data.memberError }];
	}
	async function remove() {
		asking = false;
		await historySettled();
		blocked = null;
		const name = member.displayName; // The member goes from the page's data with them.
		if (await removing.send('/settings?/removeMember', { targetUserId: member.id }, [], 'Not removed')) {
			await goto('/settings/members', { replaceState: true, invalidateAll: true });
			return phoneNotice.show(`Removed ${name}`);
		}
		const held = removing.data.blockedAccounts as { name: string }[] | undefined;
		blocked = held?.length ? `Reassign or unshare these accounts first: ${held.map((a) => a.name).join(', ')}.` : String(removing.data.memberError ?? `${removing.problem?.title} ${removing.problem?.text}`);
	}
</script>

<h1 class="sr-only">{member.displayName}</h1>
<div class="-mx-4 -mt-4">
	{#if blocked}<p class="flex items-start gap-2.5 bg-warn-weak px-4 py-2.5" role="alert"><CircleAlert size={20} class="flex-none text-warn" aria-hidden="true" /><span>{blocked}</span></p>{/if}
	<PhoneField label="Username" value={member.username} still />
	<PhoneField label="Role" value={member.role === 'admin' ? 'Admin' : 'Member'} still />
	<PhoneField label="Last active" value={member.lastActiveAt ? formatDate(member.lastActiveAt) : 'Never'} still />
</div>
{#if member.role !== 'admin'}
	<div class="flex flex-col gap-2 pt-4">
		<Button variant="outline" class="h-12" onclick={reset}><KeyRound class="size-5" aria-hidden="true" />Reset password</Button>
		<Button variant="outline" class="h-12 text-neg" disabled={removing.busy} onclick={() => (asking = true)}>Remove from the group</Button>
	</div>
{/if}

<PhoneForm bind:open title={`Reset ${member.displayName}'s password`} onsave={() => void save()} dirty={password !== ''} busy={post.busy} problem={post.problem} askTitle="Throw this away?" ask={`${member.displayName}'s password stays as it was until you save.`}>
	<PhoneField label="Temporary password" input="username" bind:value={password} bind:ref={input} error={post.errors.password} maxlength={TEXT_LIMITS.password} oninput={() => post.clear('password')} onenter={() => void save()} />
	<p class="px-4 pt-1.5 text-body text-text-muted">At least 10 characters. Tell it to {member.displayName}: they'll choose their own at the next sign-in, and every device they're signed in on is signed out.</p>
</PhoneForm>
<PhoneAsk bind:open={asking} title={`Remove ${member.displayName} from the group?`} yes="Remove" no={`Keep ${member.displayName}`} onyes={() => void remove()}>They lose access to every shared account and can't sign in. Their own accounts are kept but no one can see them. This can't be undone.</PhoneAsk>
