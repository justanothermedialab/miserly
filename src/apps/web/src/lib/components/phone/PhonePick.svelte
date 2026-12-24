<!--
	PhonePick.svelte: a list a form opens (payee, category, account), a page inside the sheet. The
	search box is at the bottom, by the thumb and on the keyboard; what matches sits just above it, and
	Enter takes the first.
-->
<script lang="ts" module>
	export interface PickItem {
		readonly key: string;
		readonly label: string;
		/** A section's colour icon, "add" for the plus, "transfer" for the two arrows. */
		readonly icon?: string;
		readonly note?: string;
		readonly on?: boolean;
		/** Opens another list, so it has an arrow. */
		readonly opens?: boolean;
	}
	export interface PickGroup {
		readonly heading?: string;
		readonly items: readonly PickItem[];
	}
</script>

<script lang="ts">
	import { ArrowLeftRight, Check, ChevronRight, Plus, Search, X } from '@lucide/svelte';
	import ColourIcon from '$lib/components/ColourIcon.svelte';
	import PhoneTop from './PhoneTop.svelte';

	let {
		title,
		placeholder,
		groups,
		onpick,
		onback,
		first = false,
		note,
		maxlength
	}: {
		title: string;
		placeholder: string;
		/** The list for what is typed ('' before anything is). */
		groups: (typed: string) => readonly PickGroup[];
		onpick: (key: string) => void;
		onback: () => void;
		/** The sheet's own first page, so it has Cancel. */
		first?: boolean;
		/** A line above the list. */
		note?: string;
		maxlength?: number;
	} = $props();
	let typed = $state('');
	let input = $state<HTMLInputElement | null>(null);
	const shown = $derived(groups(typed.trim()).filter((g) => g.items.length > 0));
</script>

<PhoneTop {title} {...first ? { oncancel: onback } : { onback }} />
<div class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain" data-phone-pick>
	<div class="pb-6 {typed.trim() ? 'mt-auto' : ''}">
		{#if note && !typed.trim()}<p class="px-4 pt-1.5 pb-2.5 text-body text-text-muted">{note}</p>{/if}
		{#each shown as g, i (g.heading ?? `none-${i}`)}
			{#if g.heading}<h3 class="flex min-h-11 items-center px-4 pt-4 pb-1 text-caption font-semibold text-text-muted">{g.heading}</h3>{/if}
			{#each g.items as it (it.key)}
				<button type="button" aria-current={it.on ? 'true' : undefined} class="flex min-h-12 w-full items-center gap-3 border-b border-divider px-4 text-left text-touch active:bg-control-hover" onclick={() => onpick(it.key)}>
					{#if it.icon === 'transfer'}<span class="grid size-6 flex-none place-items-center"><ArrowLeftRight size={20} aria-hidden="true" /></span>{:else if it.icon === 'add'}<span class="grid size-6 flex-none place-items-center"><Plus size={20} aria-hidden="true" /></span>{:else if it.icon}<ColourIcon name={it.icon} size={24} />{/if}
					<span class="min-w-0 flex-1 truncate">{it.label}</span>
					{#if it.note}<span class="num flex-none text-body text-text-muted">{it.note}</span>{/if}
					{#if it.opens}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />{/if}
					{#if it.on}<Check size={20} class="flex-none" aria-hidden="true" />{/if}
				</button>
			{/each}
		{/each}
		{#if shown.length === 0}<p class="px-4 py-3 text-touch text-text-muted">Nothing matches.</p>{/if}
	</div>
</div>
<form
	class="flex-none border-t border-divider bg-ground px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
	onsubmit={(e) => {
		e.preventDefault();
		const first = shown[0]?.items[0];
		if (typed.trim() && first) onpick(first.key);
	}}
>
	<label class="flex h-11 items-center gap-2 rounded-control border border-border border-b-text-muted bg-surface pl-3 text-text-muted focus-within:border-b-2 focus-within:border-b-brand">
		<Search size={20} class="flex-none" aria-hidden="true" />
		<input bind:this={input} bind:value={typed} {placeholder} {maxlength} aria-label={placeholder} type="text" autocomplete="off" enterkeyhint="done" class="h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-text-muted" />
		{#if typed}
			<button type="button" aria-label="Clear" class="grid size-11 flex-none place-items-center" onclick={() => { typed = ''; input?.focus(); }}><X size={20} aria-hidden="true" /></button>
		{/if}
	</label>
</form>
