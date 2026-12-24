<!--
	PhoneKeypad.svelte: the phone's own number keys (its keyboard takes half the screen, this a third).
	The tall key says what comes next. A key works on the press, so fast typing drops nothing.
-->
<script lang="ts">
	import { Delete } from '@lucide/svelte';

	let {
		onkey,
		onsign,
		onclear,
		go,
		busy = false
	}: {
		/** A digit, "00", "." or "del". */
		onkey: (key: string) => void;
		/** −/+; without it the key does nothing (a rate has no sign). */
		onsign?: () => void;
		/** A value has no sign: Clear in its place. */
		onclear?: () => void;
		go: { label: string; run: () => void };
		busy?: boolean;
	} = $props();
	const ROWS = ['1', '2', '3', 'del', '4', '5', '6', 'sign', '7', '8', '9', 'go', '.', '0', '00'];
	const key = 'grid touch-manipulation place-items-center rounded-key bg-key text-digit select-none active:opacity-60 disabled:opacity-40';
	const press = (k: string) => (e: PointerEvent) => {
		if (e.button !== 0) return;
		e.preventDefault(); // Focus stays where it is, and no second click.
		onkey(k);
	};
	/** A screen reader or a switch clicks without a press. */
	const click = (k: string) => (e: MouseEvent) => e.detail === 0 && onkey(k);
</script>

<div role="group" aria-label="Number keys" class="grid flex-none grid-cols-4 gap-1.5 bg-keys p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]" style="grid-auto-rows:clamp(36px, 11dvh, 52px)">
	{#each ROWS as k (k)}
		{#if k === 'del'}
			<button type="button" class={key} aria-label="Delete a digit" onpointerdown={press(k)} onclick={click(k)}><Delete size={20} aria-hidden="true" /></button>
		{:else if k === 'sign' && onclear}
			<button type="button" class="{key} text-touch" onclick={onclear}>Clear</button>
		{:else if k === 'sign'}
			<button type="button" class={key} aria-label="Money out or in" disabled={!onsign} onclick={onsign}>−/+</button>
		{:else if k === 'go'}
			<button type="button" class="row-span-2 ml-1.5 grid touch-manipulation place-items-center rounded-key bg-primary text-touch font-semibold text-primary-foreground select-none active:opacity-80 disabled:opacity-50" disabled={busy} onclick={go.run}>{go.label}</button>
		{:else}
			<button type="button" class="{key} num" onpointerdown={press(k)} onclick={click(k)}>{k}</button>
		{/if}
	{/each}
</div>
