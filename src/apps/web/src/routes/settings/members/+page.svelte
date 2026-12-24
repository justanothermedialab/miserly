<!-- Members, a page of its own on a phone. The window has it on Settings itself. -->
<script lang="ts">
	import PhoneMembers from '$lib/components/phone/PhoneMembers.svelte';
	import OnlyPhone from '$lib/components/phone/OnlyPhone.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<OnlyPhone instead="/settings"><PhoneMembers members={data.members} /></OnlyPhone>
