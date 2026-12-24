<!--
	A row of links that reads as one switch: the Dashboard's range buttons, reused for the holdings
	chart's ranges and a fund page's Transactions / Chart (same thing, same
	look). Links, so the choice is in the URL and the page's load re-runs on the server.
-->
<script lang="ts">
	let {
		label,
		items,
		fill = false,
		fit = false
	}: {
		/** What the switch chooses, for screen readers ("Range", "View"). */
		label: string;
		items: { href: string; label: string; current: boolean }[];
		/** The phone's: as wide as the page and 44 px tall, the choice marked as the set draws it. It takes the
		 *  page's place in the history: the page stays where it was scrolled to, and Back leaves it. */
		fill?: boolean;
		/** Each as wide as its words need (long names beside short ones). */
		fit?: boolean;
	} = $props();
</script>

<nav aria-label={label} class="rounded-control border border-border {fill ? 'flex h-11 bg-control' : 'inline-flex gap-0.5 bg-card-2 p-0.75'}">
	{#each items as item (item.href)}
		<a
			href={item.href}
			aria-current={item.current ? 'true' : undefined}
			data-sveltekit-noscroll
			data-sveltekit-replacestate={fill ? '' : undefined}
			style={fit ? `flex:${item.label.length + 4}` : undefined}
			class="rounded-control text-body {fill ? `relative grid flex-1 place-items-center ${item.current ? 'font-semibold after:absolute after:bottom-1 after:h-0.5 after:w-4 after:rounded-full after:bg-brand-mark' : ''}` : 'px-3 py-1'} {item.current
				? fill ? 'bg-card text-foreground ring-1 ring-border dark:bg-control-hover' : 'bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-control-hover dark:shadow-none'
				: 'text-text-muted hover:bg-control hover:text-foreground'}">{item.label}</a
		>
	{/each}
</nav>
