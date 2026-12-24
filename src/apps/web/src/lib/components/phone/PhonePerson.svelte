<!-- PhonePerson.svelte: a person's row: their picture (their initials on their colour), name, a line under it. -->
<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';
	import { initialsOf } from '$lib/initials';
	import { memberColour } from '$lib/member-colour';

	let { name, username, sub, value, aside, href, onclick }: { name: string; username: string; sub?: string; value?: string; aside?: string; href?: string; onclick?: () => void } = $props();
</script>

<svelte:element this={href ? 'a' : onclick ? 'button' : 'div'} {href} type={!href && onclick ? 'button' : undefined} role={!href && onclick ? 'button' : undefined} {onclick} class="flex min-h-14 w-full items-center gap-3 border-b border-divider px-4 py-1.5 text-left {href || onclick ? 'active:bg-control-hover' : ''}">
	<span class="grid size-6 flex-none place-items-center rounded-full text-caption font-semibold text-white" style="background:{memberColour(username)}" aria-hidden="true">{initialsOf(name)}</span>
	<span class="min-w-0 flex-1"><span class="block truncate text-touch">{name}</span>{#if sub}<span class="block truncate text-body text-text-muted">{sub}</span>{/if}</span>
	{#if value}<span class="flex-none text-right"><span class="block text-touch {aside ? '' : 'num'}">{value}</span>{#if aside}<span class="block text-body text-text-muted">{aside}</span>{/if}</span>{/if}
	{#if href}<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />{/if}
</svelte:element>
