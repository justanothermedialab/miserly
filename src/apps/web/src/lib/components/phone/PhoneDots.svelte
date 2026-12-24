<!--
	PhoneDots.svelte: a page's three dots and the small menu that opens under them (the set: a menu opens
	where it was tapped). The phone's Back closes it.
-->
<script lang="ts" module>
	import { ArrowDown, ArrowUp, Copy, Download, Eye, EyeOff, Pencil, Plus, RotateCw, SquareCheck, Users } from '@lucide/svelte';
	const ICONS = { edit: Pencil, share: Users, select: SquareCheck, export: Download, add: Plus, show: Eye, hide: EyeOff, copy: Copy, up: ArrowUp, down: ArrowDown, reopen: RotateCw };
	export interface DotItem { readonly label: string; readonly icon: keyof typeof ICONS; readonly run: () => void }
</script>

<script lang="ts">
	import { DropdownMenu } from 'bits-ui';
	import { Ellipsis } from '@lucide/svelte';
	import { backCloses, historySettled } from '$lib/phone-history.svelte';

	let { items }: { items: readonly DotItem[] } = $props();
	let open = $state(false);
	backCloses(() => open, () => (open = false));
	/** What it opens takes its place in the history once the menu has given up its own. */
	async function pick(item: DotItem) {
		open = false;
		await historySettled();
		item.run();
	}
</script>

<DropdownMenu.Root bind:open>
	<DropdownMenu.Trigger aria-label="More" data-phone-dots class="grid size-11 flex-none place-items-center rounded-control active:bg-control-hover"><Ellipsis size={20} aria-hidden="true" /></DropdownMenu.Trigger>
	<DropdownMenu.Portal>
		{#if open}<div class="fixed inset-0 z-40 bg-black/18 dark:bg-black/40" aria-hidden="true"></div>{/if}
		<DropdownMenu.Content sideOffset={-2} align="end" collisionPadding={8} data-phone-pop class="z-50 w-67 max-w-[calc(100vw-16px)] overflow-hidden rounded-overlay border border-border bg-popover py-1 text-popover-foreground shadow-[var(--shadow-pop)] outline-none data-open:animate-in data-open:fade-in-0 data-open:motion-fast data-open:ease-decelerate">
			{#each items as it, i (it.label)}
				{@const Icon = ICONS[it.icon]}
				<DropdownMenu.Item class="flex min-h-13 items-center gap-3 px-4 text-touch outline-none select-none active:bg-control-hover data-highlighted:bg-control-hover {i < items.length - 1 ? 'border-b border-divider' : ''}" onSelect={() => void pick(it)}>
					<span class="grid size-6 flex-none place-items-center"><Icon size={20} aria-hidden="true" /></span>
					<span class="min-w-0 flex-1 truncate">{it.label}</span>
				</DropdownMenu.Item>
			{/each}
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>
