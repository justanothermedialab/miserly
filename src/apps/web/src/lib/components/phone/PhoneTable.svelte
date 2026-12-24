<!--
	PhoneTable.svelte: a report's whole table on a phone (the set). The names stay at the left and one figure
	at the right; the months slide between them, whole ones only, so no figure is ever cut to a smaller one.
	An arrow beside the first heading says more are to the left. What the held column shows is a menu.
	Turned sideways there is room for every figure, so the menu's others are columns too.
-->
<script lang="ts" module>
	export interface Cell { readonly text: string; readonly href?: string; readonly said?: string; readonly tone?: string; readonly under?: string }
	export interface TableRow { readonly key: string; readonly group?: string; readonly name: string; readonly href?: string; readonly cells: readonly Cell[]; readonly held: Readonly<Record<string, Cell>> }
</script>

<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { DropdownMenu } from 'bits-ui';
	import { Check, ChevronDown, ChevronLeft } from '@lucide/svelte';
	import { backCloses } from '$lib/phone-history.svelte';

	let {
		name,
		caption,
		columns,
		rows,
		foot,
		held
	}: {
		/** The first column's heading. */
		name: string;
		/** What the table is, for a screen reader. */
		caption: string;
		columns: readonly { label: string; under?: string }[];
		rows: readonly TableRow[];
		foot: readonly (TableRow & { quiet?: boolean })[];
		/** What the last column can show; the first is what it opens on. */
		held: readonly { key: string; label: string; long: string }[];
	} = $props();

	let picked = $state<string | null>(null);
	let sideways = $state(false);
	const shown = $derived(sideways ? held[0]! : (held.find((h) => h.key === picked) ?? held[0]!));
	/** Beside the months when there is room: every other figure the held column could show. */
	const extra = $derived(sideways ? held.slice(1) : []);
	let menu = $state(false);
	backCloses(() => menu, () => (menu = false));

	let frame = $state<HTMLElement | null>(null);
	let width = $state(0);
	/** The names' column takes what the whole months leave over, so nothing peeks out beside it. */
	let first = $state(0);
	let more = $state(false);
	const COLS = $derived(columns.length + extra.length);

	/** As many whole columns as fit between the held ones, each as wide as the widest figure needs. */
	async function fit() {
		if (!frame) return;
		width = first = 0;
		await tick();
		if (!frame) return;
		const heads = [...frame.querySelectorAll<HTMLElement>('thead th')].map((h) => h.offsetWidth);
		// Everything fits: the table spreads itself.
		if (COLS > 0 && frame.scrollWidth > frame.clientWidth) {
			const room = frame.clientWidth - heads[0]! - heads.at(-1)!;
			const n = Math.max(1, Math.floor(room / Math.max(...heads.slice(1, -1), 1)));
			width = Math.floor(room / n);
			first = heads[0]! + Math.max(0, room - n * width);
		} else first = heads[0]!;
		await tick();
		seen();
	}
	const seen = () => (more = !!frame && frame.scrollLeft > 4);
	onMount(() => {
		const mq = matchMedia('(orientation: landscape) and (height < 500px)');
		const read = () => (sideways = mq.matches);
		read();
		mq.addEventListener('change', read);
		return () => mq.removeEventListener('change', read);
	});
	$effect(() => {
		void [columns, rows, shown, extra];
		if (!frame) return;
		const el = frame;
		let was = 0;
		const ro = new ResizeObserver(() => {
			if (el.clientWidth === was) return;
			was = el.clientWidth;
			// The latest month shows first.
			void fit().then(() => {
				el.scrollLeft = el.scrollWidth;
				seen();
			});
		});
		ro.observe(el);
		return () => ro.disconnect();
	});
	const cell = 'border-b border-divider text-right whitespace-nowrap';
	const names = 'sticky left-0 z-10 max-w-31 min-w-22 truncate border-r border-r-border-strong bg-background pr-1 pl-4 text-left sideways:max-w-44';
	const last = 'sticky right-0 z-10 min-w-23 border-l border-l-border-strong bg-background pr-4 pl-2 font-semibold';
</script>

{#snippet figure(c: Cell | undefined)}
	{#if c?.href}<a href={c.href} aria-label={c.said} class="flex h-full min-h-9 flex-col items-end justify-center">{c.text}</a>{:else}{c?.text ?? ''}{/if}
	{#if c?.under}<span class="block text-caption font-normal text-text-muted">{c.under}</span>{/if}
{/snippet}

<div bind:this={frame} onscroll={seen} data-phone-table class="min-h-0 flex-1 overflow-auto overscroll-contain border-t border-divider [scrollbar-width:none] [scroll-snap-type:x_mandatory] " style="scroll-padding-left:{first}px" class:more role="region" aria-label={caption}>
	<table class="min-w-full border-separate border-spacing-0 text-body">
		<caption class="sr-only">{caption}</caption>
		<thead>
			<tr>
				<th scope="col" class="{names} top-0 z-30! h-11 border-b border-b-divider text-caption font-semibold text-text-muted" style={first ? `min-width:${first}px;max-width:${first}px` : undefined}>
					<span class="flex items-center justify-between gap-2">{name}{#if more}<ChevronLeft size={16} class="flex-none" aria-hidden="true" />{/if}</span>
				</th>
				{#each columns as c, i (i)}
					<th scope="col" class="{cell} sticky top-0 z-20 h-11 [scroll-snap-align:start] bg-background pr-2 pl-1 text-caption font-semibold text-text-muted" style={width ? `min-width:${width}px` : undefined}>{c.label}{#if c.under}<span class="block">{c.under}</span>{/if}</th>
				{/each}
				{#each extra as e (e.key)}<th scope="col" class="{cell} sticky top-0 z-20 h-11 [scroll-snap-align:start] bg-background pr-2 pl-1 text-caption font-semibold text-text-muted" style={width ? `min-width:${width}px` : undefined}>{e.label}</th>{/each}
				<th scope="col" class="{last} top-0 z-30! h-11 border-b border-b-divider px-0! text-right text-caption">
					{#if held.length > 1 && !sideways}
						<DropdownMenu.Root bind:open={menu}>
							<DropdownMenu.Trigger aria-label={`${shown.long}: change what this column shows`} class="ml-auto flex h-11 w-full items-center justify-end gap-0.5 pr-2.5 pl-2 active:bg-control-hover">{shown.label}<ChevronDown size={16} aria-hidden="true" /></DropdownMenu.Trigger>
							<DropdownMenu.Portal>
								{#if menu}<div class="fixed inset-0 z-40 bg-black/18 dark:bg-black/40" aria-hidden="true"></div>{/if}
								<DropdownMenu.Content sideOffset={2} align="end" collisionPadding={8} data-phone-pop class="z-50 w-67 max-w-[calc(100vw-16px)] overflow-hidden rounded-overlay border border-border bg-popover py-1 text-popover-foreground shadow-[var(--shadow-pop)] outline-none data-open:animate-in data-open:fade-in-0 data-open:motion-fast data-open:ease-decelerate">
									{#each held as h, hi (h.key)}
										<DropdownMenu.Item class="flex min-h-13 items-center gap-3 px-4 text-touch outline-none select-none active:bg-control-hover data-highlighted:bg-control-hover {hi < held.length - 1 ? 'border-b border-divider' : ''}" onSelect={() => { picked = h.key; }}>
											<span class="flex-1">{h.long}</span>{#if h.key === shown.key}<Check size={20} aria-hidden="true" />{/if}
										</DropdownMenu.Item>
									{/each}
								</DropdownMenu.Content>
							</DropdownMenu.Portal>
						</DropdownMenu.Root>
					{:else}<span class="pr-4 pl-2">{shown.label}</span>{/if}
				</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as r (r.key)}
				{#if r.group}
					<tr><td class="{names} h-8 border-r-transparent! border-b border-b-divider text-caption font-semibold text-text-muted">{r.group}</td><td colspan={COLS} class="border-b border-divider"></td><td class="{last} border-b border-l-transparent! border-b-divider"></td></tr>
				{/if}
				<tr>
					<th scope="row" class="{names} h-11 border-b border-b-divider font-normal sideways:h-9">{#if r.href}<a href={r.href} class="flex min-h-9 items-center"><span class="truncate">{r.name}</span></a>{:else}{r.name}{/if}</th>
					{#each r.cells as c, i (i)}<td class="{cell} num h-11 pr-2 pl-1 sideways:h-9 {c.tone ?? ''}">{@render figure(c)}</td>{/each}
					{#each extra as e (e.key)}<td class="{cell} num pr-2 pl-1 text-text-muted">{@render figure(r.held[e.key])}</td>{/each}
					<td class="{last} num border-b border-b-divider text-right whitespace-nowrap {r.held[shown.key]?.tone ?? ''}">{@render figure(r.held[shown.key])}</td>
				</tr>
			{/each}
		</tbody>
		<tfoot>
			{#each foot as r, fi (r.key)}
				{@const stick = fi === 0 && foot.length === 1 ? 'sticky bottom-0 z-20' : ''}
				<tr class={r.quiet ? 'text-text-muted' : 'font-semibold'}>
					<th scope="row" class="{names} {stick ? 'bottom-0 z-30!' : ''} h-11 border-t border-b border-t-border-strong border-b-divider {r.quiet ? 'border-t-transparent! font-normal' : 'font-semibold'} sideways:h-9">{r.name}</th>
					{#each r.cells as c, i (i)}<td class="{cell} num {stick} h-11 border-t bg-background pr-2 pl-1 {r.quiet ? 'border-t-transparent' : 'border-t-border-strong'} sideways:h-9 {c.tone ?? ''}">{@render figure(c)}</td>{/each}
					{#each extra as e (e.key)}<td class="{cell} num {stick} border-t bg-background pr-2 pl-1 {r.quiet ? 'border-t-transparent' : 'border-t-border-strong'}">{@render figure(r.held[e.key])}</td>{/each}
					<td class="{last} num {stick ? 'bottom-0 z-30!' : ''} border-t border-b border-b-divider text-right whitespace-nowrap {r.quiet ? 'border-t-transparent font-normal' : 'border-t-border-strong'} {r.held[shown.key]?.tone ?? ''}">{@render figure(r.held[shown.key])}</td>
				</tr>
			{/each}
		</tfoot>
	</table>
</div>

<style>
	/* A shade at the names' edge while months are under it. */
	.more :is(thead, tbody, tfoot) tr > :first-child {
		overflow: visible;
	}
	.more tr > :first-child::after {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 100%;
		width: 14px;
		background: linear-gradient(90deg, rgba(0, 0, 0, 0.12), transparent);
		pointer-events: none;
	}
</style>
