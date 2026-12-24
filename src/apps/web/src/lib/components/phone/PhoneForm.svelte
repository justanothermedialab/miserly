<!--
	PhoneForm.svelte: a full sheet to type in (the set): Cancel, its name and the action at the top, the
	action again in black at the bottom, and pages inside it with Back. Cancel, the phone's Back and a tap
	above it all ask before typed text is lost; a reload or a closed tab asks too.
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import PhoneAsk from './PhoneAsk.svelte';
	import PhoneFoot from './PhoneFoot.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhoneToast from './PhoneToast.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let {
		open = $bindable(false),
		title,
		save = 'Save',
		low,
		onsave,
		dirty = false,
		busy = false,
		blocked = false,
		note,
		problem,
		ask,
		askTitle = 'Throw this change away?',
		inside = false,
		onleave,
		page,
		foot,
		cancel = 'Cancel',
		onback,
		children,
		ref = $bindable(null)
	}: {
		open?: boolean;
		title: string;
		/** The action's name; null for a sheet with none (its buttons are in it). */
		save?: string | null;
		/** The black button's words when they say more. */
		low?: string;
		onsave?: () => void;
		/** Something typed or picked would be lost. */
		dirty?: boolean;
		busy?: boolean;
		/** The action can't be taken yet; `note` says why. */
		blocked?: boolean;
		note?: string | null;
		problem?: { title: string; text: string } | null;
		/** What is lost, in the question: "Groceries stays as it was until you save." */
		ask?: string;
		askTitle?: string;
		/** A page inside it shows: Back goes to the form. */
		inside?: boolean;
		onleave?: () => void;
		page?: Snippet;
		/** In place of the black button (the number keys). */
		foot?: Snippet;
		cancel?: string;
		/** The form itself is a page behind another: an arrow in place of Cancel. */
		onback?: () => void;
		children: Snippet;
		ref?: HTMLElement | null;
	} = $props();
	let asking = $state(false);
	let after: (() => void) | null = null;

	function back() {
		if (busy) return;
		if (inside) {
			onleave?.();
			void tick().then(() => ref?.focus({ preventScroll: true }));
		} else if (asking) asking = false;
		else if (dirty) [after, asking] = [onback ?? null, true];
		else if (onback) onback();
		else open = false;
	}
	/** The page inside takes the focus with it, for a keyboard or a screen reader. */
	$effect(() => {
		if (inside) void tick().then(() => ref?.contains(document.activeElement) || ref?.focus({ preventScroll: true }));
	});
	$effect(() => {
		if (!open) return void (asking = false);
		untrack(() => phoneNotice.clear()); // The last page's message would lie over the keys.
		phoneNotice.inSheet = true;
		return () => (phoneNotice.inSheet = false);
	});
	$effect(() => {
		if (!open || !dirty || 'miserlyDesktop' in window) return; // Electron would refuse to close, and not say so.
		const stay = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener('beforeunload', stay);
		return () => window.removeEventListener('beforeunload', stay);
	});
	const action = $derived(save === null ? undefined : { label: save, run: () => onsave?.(), busy, disabled: blocked });
</script>

<PhoneFull {open} onback={back} bind:ref>
	{#if inside && page}
		{@render page()}
	{:else}
		{#if onback}<PhoneTop {title} onback={back} {action} />{:else}<PhoneTop {title} oncancel={back} {cancel} {action} />{/if}
		<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">{@render children()}</div>
		{#if foot}{@render foot()}{:else if save !== null}<PhoneFoot label={low ?? save} onclick={() => onsave?.()} {busy} disabled={blocked} {problem} {note} />{/if}
		{#if open}<PhoneToast class="bottom-20" />{/if}
	{/if}
</PhoneFull>

<PhoneAsk
	bind:open={asking}
	title={askTitle}
	yes="Throw away"
	no="Keep typing"
	safe
	onyes={() => {
		asking = false;
		if (after) after();
		else open = false;
	}}>{ask ?? 'What you typed is not saved.'}</PhoneAsk>
