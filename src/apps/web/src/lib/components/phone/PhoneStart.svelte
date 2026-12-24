<!--
	PhoneStart.svelte: the pages before the app on a phone (the set): sign-in, set-up, and a password that
	must be changed. The mark in the middle of what is left, the fields by the thumb, the one button low.
-->
<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { CircleAlert } from '@lucide/svelte';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import Logomark from '$lib/components/Logomark.svelte';
	import { Button } from '$lib/components/ui/button';

	let {
		title,
		label,
		action,
		problem = null,
		onfailure,
		children
	}: {
		/** What is being done, under the name. */
		title: string;
		label: string;
		action?: string;
		/** What is wrong with no field of its own. */
		problem?: string | null;
		onfailure?: (form: HTMLFormElement) => void;
		children: Snippet;
	} = $props();
	let busy = $state(false);
	let gone = $state(false);

	const submit: SubmitFunction = ({ formElement }) => {
		busy = true;
		gone = false;
		return async ({ result, update }) => {
			busy = false;
			// The server didn't answer: what was typed stays, and the page isn't replaced by an error.
			if (result.type === 'error') return void (gone = true);
			await update({ reset: false });
			if (result.type !== 'failure') return;
			await tick();
			if (onfailure) onfailure(formElement);
			else formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
		};
	};
	const said = $derived(gone ? "This phone can't reach Miserly. Try again once it can." : problem);
</script>

<form method="POST" {action} use:enhance={submit} class="flex h-dvh flex-col bg-background">
	<div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
		<div class="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-8 text-center">
			<Logomark size={36} />
			<div><div class="text-body-lg font-semibold">Miserly</div><h1 class="text-body text-text-muted">{title}</h1></div>
		</div>
		<div class="flex-none pb-3">{@render children()}</div>
	</div>
	{#if said}<p class="flex flex-none items-start gap-2.5 bg-warn-weak px-4 py-2.5 text-body" role="alert"><CircleAlert size={20} class="flex-none text-warn" aria-hidden="true" /><span>{said}</span></p>{/if}
	<div class="flex-none border-t border-divider bg-ground px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"><Button type="submit" class="h-12 w-full" disabled={busy}>{label}</Button></div>
</form>
