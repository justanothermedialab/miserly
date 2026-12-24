<!--
	PhoneFull.svelte: the phone's full sheet, for anything typed or set (the set's rule; a menu or a
	question is PhoneSheet). It stops 10 px short of the top (under Windows' buttons in a narrow window), so
	the page shows it is still there. The
	phone's own Back, Escape and a tap above it all ask `onback`, which closes it, goes back a page
	inside it, or asks first. An iPhone doesn't shrink the page for its keyboard, so the sheet follows
	the part of the screen that shows.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { keyboardEdge } from '$lib/keyboard-edge.svelte';
	import { backCloses } from '$lib/phone-history.svelte';
	import { DialogOverlay } from '$lib/components/ui/dialog';

	let {
		open,
		onback,
		onkeydown,
		ref = $bindable(null),
		children
	}: { open: boolean; onback: () => void; onkeydown?: (e: KeyboardEvent) => void; ref?: HTMLElement | null; children: Snippet } = $props();

	backCloses(() => open, () => onback());
	const edge = keyboardEdge(() => open);
	// The keyboard takes the lower half: the field typed in moves clear of what is left at the bottom.
	$effect(() => {
		if (!open) return;
		const clear = () =>
			requestAnimationFrame(() => {
				const field = document.activeElement;
				if (field instanceof HTMLInputElement && ref?.contains(field)) field.scrollIntoView({ block: 'center' });
			});
		window.addEventListener('resize', clear);
		return () => window.removeEventListener('resize', clear);
	});
</script>

<Dialog.Root {open}>
	<Dialog.Portal>
		<DialogOverlay />
		<Dialog.Content
			bind:ref
			data-slot="dialog-content"
			data-phone-sheet
			style="top:calc({edge.top}px + max(10px, var(--caption-h)));bottom:{edge.bottom}px"
			class="fixed inset-x-0 z-50 flex flex-col overflow-hidden rounded-t-sheet bg-background text-body text-foreground shadow-[var(--elevation-dialog)] outline-none data-open:animate-in data-open:slide-in-from-bottom data-open:motion-normal data-open:ease-decelerate data-closed:pointer-events-none! data-closed:animate-out data-closed:slide-out-to-bottom data-closed:motion-fast data-closed:ease-accelerate"
			onOpenAutoFocus={(e) => {
				e.preventDefault();
				ref?.focus();
			}}
			onEscapeKeydown={(e) => {
				e.preventDefault();
				onback();
			}}
			onInteractOutside={(e) => {
				e.preventDefault();
				onback();
			}}
			{onkeydown}
		>
			{@render children()}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
