<!--
	PhoneField.svelte: one thing shown or typed, its name at the left and its value at the right (the set).
	With `onclick` or `href` it opens a page, so it has the arrow; with `value` bound and `input` it is
	typed in place; else it is only shown, grey. What is wrong with it is said under it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ChevronRight, CircleAlert } from '@lucide/svelte';

	let {
		label,
		note,
		value = $bindable(''),
		shown,
		placeholder = '',
		input,
		error,
		href,
		onclick,
		num = false,
		still = false,
		unit,
		end,
		name,
		maxlength,
		minlength,
		required = false,
		autocomplete = 'off',
		enterkeyhint = 'done',
		onenter,
		oninput,
		onfocus,
		ref = $bindable(null)
	}: {
		label: string;
		/** A line under the name. */
		note?: string;
		value?: string;
		/** What shows in place of `value` (a picked thing's name). */
		shown?: string;
		placeholder?: string;
		/** Typed in place: the phone's keyboard it wants. */
		input?: 'text' | 'decimal' | 'password' | 'username';
		error?: string;
		href?: string;
		onclick?: () => void;
		num?: boolean;
		/** Can't be changed: grey. */
		still?: boolean;
		/** After what is typed: "%". */
		unit?: string;
		/** At its end (a switch). */
		end?: Snippet;
		name?: string;
		maxlength?: number;
		minlength?: number;
		required?: boolean;
		autocomplete?: 'off' | 'username' | 'current-password' | 'new-password';
		enterkeyhint?: 'done' | 'next' | 'go';
		onenter?: () => void;
		oninput?: () => void;
		onfocus?: () => void;
		ref?: HTMLInputElement | null;
	} = $props();
	const id = $props.id();
	const text = $derived(shown ?? value);
	const line = $derived(`flex w-full items-center gap-3 px-4 py-1 text-left text-touch ${note ? 'min-h-15' : 'min-h-13'} ${error ? 'border-b-2 border-b-neg' : 'border-b border-divider'}`);
</script>

{#snippet named()}<span class="{end ? 'min-w-0 flex-1' : 'max-w-[62%] flex-none'} text-text-muted">{label}{#if note}<span class="block text-body {end ? 'max-w-60' : ''}">{note}</span>{/if}</span>{/snippet}

{#if input}
	<label class="{line} {error ? '' : 'focus-within:border-b-2 focus-within:border-b-brand-mark'}">
		{@render named()}
		<input
			bind:this={ref}
			bind:value
			{name}
			{placeholder}
			{maxlength}
			{minlength}
			{required}
			{enterkeyhint}
			{onfocus}
			oninput={() => oninput?.()}
			type={input === 'password' ? 'password' : 'text'}
			inputmode={input === 'decimal' ? 'decimal' : undefined}
			autocapitalize={input === 'text' ? undefined : 'none'}
			spellcheck={input === 'text' ? undefined : false}
			{autocomplete}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={error ? `${id}-err` : undefined}
			onkeydown={(e) => {
				if (e.key !== 'Enter' || (!onenter && name)) return; // A plain form sends itself.
				e.preventDefault();
				if (onenter) onenter();
				else e.currentTarget.blur();
			}}
			class="h-11 min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-text-muted {num || input === 'decimal' ? 'num' : ''}"
		/>{#if unit}<span class="-ml-3 flex-none" aria-hidden="true">{unit}</span>{/if}
	</label>
{:else if href || onclick}
	<svelte:element this={href ? 'a' : 'button'} {href} type={href ? undefined : 'button'} role={href ? undefined : 'button'} {onclick} class="{line} active:bg-control-hover">
		{@render named()}
		<span class="min-w-0 flex-1 truncate text-right {num ? 'num' : ''} {text ? '' : 'text-text-muted'}">{text || placeholder}</span>
		<ChevronRight size={16} class="-ml-1 flex-none text-text-muted" aria-hidden="true" />
	</svelte:element>
{:else if end}
	<label class={line}>{@render named()}{@render end()}</label>
{:else}
	<div class={line}>{@render named()}<span class="min-w-0 flex-1 truncate text-right {num ? 'num' : ''} {still ? 'text-text-muted' : ''}">{text || placeholder}</span></div>
{/if}
{#if error}<p id="{id}-err" class="flex items-start gap-1.5 px-4 pt-1.5 pb-1 text-body text-neg" role="alert"><CircleAlert size={16} class="mt-0.5 flex-none" aria-hidden="true" /><span>{error}</span></p>{/if}
