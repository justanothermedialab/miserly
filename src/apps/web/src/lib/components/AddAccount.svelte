<!--
  AddAccount.svelte — the launcher for the Add account dialog. The dialog opens
  over whatever page you are on, like Quick Add, instead of sending you to All accounts first;
  after Save you land in the new account. Like QuickAdd.svelte, the dialog body is fetched on
  first use so it adds nothing to every page's first load.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { ADD_ACCOUNT_EVENT } from '$lib/add-account';
	import { usePhone } from '$lib/phone-context.svelte';

	let mounted = $state(false);
	let request = $state<{ type: string | null; seq: number } | null>(null);
	let seq = 0;
	function fire(type: string | null) {
		mounted = true;
		request = { type, seq: ++seq };
	}

	$effect(() => {
		const onOpen = (e: Event) => fire((e as CustomEvent<{ type?: string }>).detail?.type ?? null);
		window.addEventListener(ADD_ACCOUNT_EVENT, onOpen);
		return () => window.removeEventListener(ADD_ACCOUNT_EVENT, onOpen);
	});

	// `?add=1[&type=…]` on any page opens the dialog, then leaves the URL so a reload doesn't.
	$effect(() => {
		const params = page.url.searchParams;
		if (params.get('add') !== '1') return;
		const type = params.get('type');
		const url = new URL(page.url);
		url.searchParams.delete('add');
		url.searchParams.delete('type');
		// First the address, then the form: on a phone the form takes a place in the history, and Back from it
		// must not come to an address that opens it again.
		void goto(url.pathname + url.search, { replaceState: true, keepFocus: true, noScroll: true }).then(() => fire(type));
	});

	const phone = usePhone();
	const body = () => import('./AddAccountBody.svelte');
	const phoneBody = () => import('./phone/PhoneAddAccount.svelte');
</script>

{#if mounted && phone.current}
	{#await phoneBody() then { default: Body }}
		<Body {request} />
	{/await}
{:else if mounted}
	{#await body() then { default: Body }}
		<Body {request} />
	{/await}
{/if}
