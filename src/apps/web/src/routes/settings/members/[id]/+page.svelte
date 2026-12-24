<!-- One member, on a phone. The window has it on Settings itself. -->
<script lang="ts">
	import PhoneMember from '$lib/components/phone/PhoneMember.svelte';
	import OnlyPhone from '$lib/components/phone/OnlyPhone.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<OnlyPhone instead="/settings"><PhoneMember member={data.member} /></OnlyPhone>
