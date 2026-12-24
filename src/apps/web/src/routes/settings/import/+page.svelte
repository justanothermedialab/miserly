<!-- The import from Actual, a page of its own on a phone. The window has it on Settings itself. -->
<script lang="ts">
	import PhoneImport from '$lib/components/phone/PhoneImport.svelte';
	import OnlyPhone from '$lib/components/phone/OnlyPhone.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<OnlyPhone instead="/settings"><PhoneImport imports={data.imports} /></OnlyPhone>
