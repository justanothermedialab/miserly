<!--
	PhoneMenu.svelte: the phone's one menu, a drawer from the left as Outlook's and Power BI's are:
	you at the top, the places the bar at the bottom doesn't have, and at the foot what is
	about you, and About. The phone's Back, the X and a tap beside it close it. No swipe opens it: that
	edge is Android's own Back.
-->
<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { goto } from '$app/navigation';
	import { ChevronRight, Info, KeyRound, LogOut, Users, X } from '@lucide/svelte';
	import ColourIcon from '$lib/components/ColourIcon.svelte';
	import { DialogOverlay } from '$lib/components/ui/dialog';
	import { dropDraft } from '$lib/add-draft';
	import { initialsOf } from '$lib/initials';
	import { memberColour } from '$lib/member-colour';
	import { backCloses, historySettled } from '$lib/phone-history.svelte';
	import PhoneAbout from './PhoneAbout.svelte';
	import PhonePassword from './PhonePassword.svelte';

	let {
		open = $bindable(false),
		user,
		group
	}: { open?: boolean; user: { id: string; username: string; displayName?: string | null }; /** The group's name, if it has one. */ group: string | null } = $props();
	const name = $derived(user.displayName ?? user.username);

	backCloses(() => open, () => (open = false));
	let [password, about] = $state([false, false]);
	/** Each takes its place in the history once the menu has given up its own. */
	async function ask(what: 'password' | 'about') {
		open = false;
		await historySettled();
		if (what === 'password') password = true;
		else about = true;
	}
	/** The menu gives up its place before the page opens. A link that took that place over would count as the
	 *  page under the menu, and Back from it would change the address and the title but not the page. */
	async function follow(e: MouseEvent, href: string) {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return; // A new tab: this one stays as it is.
		e.preventDefault();
		open = false;
		await historySettled();
		await goto(href);
	}
	/** Signing out leaves nothing typed behind on the phone. */
	function signOut(form: HTMLFormElement | null) {
		dropDraft(user.id);
		form?.requestSubmit();
	}
	let signOutForm = $state<HTMLFormElement | null>(null);
	let switchForm = $state<HTMLFormElement | null>(null);

	const PLACES = [
		{ label: 'Categories', href: '/categories', icon: 'categories' },
		{ label: 'Payees', href: '/payees', icon: 'payees' },
		{ label: 'Settings', href: '/settings', icon: 'settings' }
	];
	const row = 'flex min-h-13 w-full items-center gap-3 border-b border-divider px-4 text-left text-touch active:bg-control-hover';
</script>

{#snippet act(Icon: typeof Info, label: string, run: () => void, last = false)}
	<button type="button" class="{row} {last ? 'border-b-transparent' : ''}" onclick={run}><span class="grid size-6 flex-none place-items-center"><Icon size={20} aria-hidden="true" /></span>{label}</button>
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Portal>
		<DialogOverlay />
		<Dialog.Content
			data-slot="dialog-content"
			data-phone-menu
			class="fixed top-(--caption-h) bottom-0 left-0 z-50 flex w-75 max-w-[calc(100vw-56px)] flex-col overflow-y-auto border-r border-border bg-popover text-popover-foreground shadow-[var(--elevation-dialog)] outline-none data-open:animate-in data-open:slide-in-from-left data-open:motion-normal data-open:ease-decelerate data-closed:pointer-events-none! data-closed:animate-out data-closed:slide-out-to-left data-closed:motion-fast data-closed:ease-accelerate"
		>
			<Dialog.Title class="sr-only">Menu</Dialog.Title>
			<div class="flex flex-none items-center gap-3 border-b border-divider py-3 pr-1 pl-4">
				<span class="grid size-10 flex-none place-items-center rounded-full text-body font-semibold text-white" style="background:{memberColour(user.username)}" aria-hidden="true">{initialsOf(name)}</span>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-body-lg font-semibold">{name}</span>
					<span class="block truncate text-body text-text-muted">Signed in as {user.username}{group ? `, ${group}` : ''}</span>
				</span>
				<Dialog.Close aria-label="Close" class="grid size-11 flex-none place-items-center rounded-control active:bg-control-hover"><X size={20} aria-hidden="true" /></Dialog.Close>
			</div>
			<nav aria-label="More places" class="flex-none">
				{#each PLACES as p (p.href)}
					<a href={p.href} class={row} onclick={(e) => void follow(e, p.href)}>
						<ColourIcon name={p.icon} size={24} /><span class="flex-1">{p.label}</span><ChevronRight size={16} class="flex-none text-text-muted" aria-hidden="true" />
					</a>
				{/each}
			</nav>
			<div class="mt-auto flex-none border-t border-divider pb-[max(0.25rem,env(safe-area-inset-bottom))]">
				{@render act(KeyRound, 'Change password', () => void ask('password'))}
				{@render act(Users, 'Switch member', () => signOut(switchForm))}
				{@render act(LogOut, 'Sign out', () => signOut(signOutForm))}
				{@render act(Info, 'About Miserly', () => void ask('about'), true)}
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
<PhonePassword bind:open={password} username={user.username} />
<PhoneAbout bind:open={about} />
<form bind:this={signOutForm} method="POST" action="/signout" hidden></form>
<form bind:this={switchForm} method="POST" action="/signout?switch=1" hidden></form>
