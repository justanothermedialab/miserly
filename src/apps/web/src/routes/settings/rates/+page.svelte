<!-- Currency rates, a page of its own on a phone. The window has it on Settings itself. -->
<script lang="ts">
	import PhoneRates from '$lib/components/phone/PhoneRates.svelte';
	import OnlyPhone from '$lib/components/phone/OnlyPhone.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<OnlyPhone instead="/settings"><PhoneRates rows={data.rows} base={data.baseCurrency} first={data.deepLinkCurrency} /></OnlyPhone>
