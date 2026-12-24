<!--
	PhoneSheet.svelte: the phone's short sheet, for a question (the set's rule: anything typed is a
	full one, and a menu opens where it was tapped). From the bottom, a title and an X; a tap outside,
	Escape or the phone's Back closes it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { X } from '@lucide/svelte';
	import Logomark from '$lib/components/Logomark.svelte';
	import { DialogOverlay } from '$lib/components/ui/dialog';
	import { backCloses } from '$lib/phone-history.svelte';

	let {
		open = $bindable(false),
		title,
		sub,
		mark = false,
		children
	}: { open?: boolean; title: string; /** A line under the title. */ sub?: string; /** The diamond before it. */ mark?: boolean; children: Snippet } = $props();
	backCloses(() => open, () => (open = false));
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<DialogOverlay />
		<Dialog.Content
			data-slot="dialog-content"
			class="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-overlay bg-popover text-popover-foreground shadow-[var(--elevation-dialog)] outline-none data-open:animate-in data-open:slide-in-from-bottom data-open:motion-normal data-open:ease-decelerate data-closed:pointer-events-none! data-closed:animate-out data-closed:slide-out-to-bottom data-closed:motion-fast data-closed:ease-accelerate"
		>
			<div class="flex flex-none items-center justify-between pt-2 pr-1 pb-1 pl-4">
				<span class="flex min-w-0 items-center gap-3">
					{#if mark}<Logomark size={24} />{/if}
					<span class="min-w-0">
						<Dialog.Title class="truncate text-body-lg font-semibold">{title}</Dialog.Title>
						{#if sub}<span class="block truncate text-body text-text-muted">{sub}</span>{/if}
					</span>
				</span>
				<Dialog.Close aria-label="Close" class="grid size-11 flex-none place-items-center rounded-control hover:bg-control-hover"><X size={20} aria-hidden="true" /></Dialog.Close>
			</div>
			<div class="min-h-0 overflow-y-auto pb-[max(0.5rem,env(safe-area-inset-bottom))]">{@render children()}</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
