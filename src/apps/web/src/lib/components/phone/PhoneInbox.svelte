<!--
	PhoneInbox.svelte: To categorize on a phone (the set): the one list of transactions, each row with
	the payee's usual category as a button and Choose beside it, and Apply all above the bar. Undo is in
	the message at the bottom. The answers and the counts are the page's own (routes/inbox).
-->
<script lang="ts">
	import { deserialize } from '$app/forms';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { Button } from '$lib/components/ui/button';
	import { flowToneClass } from '$lib/format';
	import { useMoney } from '$lib/format-context';
	import { bestMatches } from '$lib/match';
	import { historySettled } from '$lib/phone-history.svelte';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhonePick, { type PickGroup } from './PhonePick.svelte';
	import PhoneTxList, { type PhoneTx } from './PhoneTxList.svelte';

	interface Row { id: string; date: string; payeeName: string | null; notes: string | null; accountName: string; currency: string; amountPaise: number; suggestedCategoryId: string | null; suggestedCategoryName: string | null }
	let {
		rows,
		total,
		suggested,
		todayIso,
		more,
		failed,
		onmore,
		categoryGroups,
		reload
	}: {
		rows: Row[];
		total: number;
		suggested: number;
		todayIso: string;
		more: boolean;
		failed: boolean;
		onmore: () => void;
		categoryGroups: { id: string; name: string; categories: { id: string; name: string }[] }[];
		/** Read the page again once an answer changed the rows. */
		reload: () => Promise<void>;
	} = $props();
	const m = useMoney();
	const byId = $derived(new Map(rows.map((r) => [r.id, r])));
	let busy = $state(false);
	let choosing = $state<string | null>(null);

	async function post(action: string, fields: [string, string][]): Promise<{ affected?: number; ids?: string[] } | null> {
		const body = new FormData();
		for (const [k, v] of fields) body.append(k, v);
		try {
			const res = await fetch(`/inbox?/${action}`, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
			const r = deserialize<{ affected?: number; ids?: string[] }, { errors?: { _?: string } }>(await res.text());
			if (r.type === 'success') return r.data ?? {};
			phoneNotice.show(r.type === 'failure' ? (r.data?.errors?._ ?? 'Not saved') : 'Not saved. Try again');
		} catch {
			phoneNotice.show("Not saved: this phone can't reach Miserly");
		}
		return null;
	}
	async function run(action: string, fields: [string, string][], say: (n: number) => string) {
		if (busy) return;
		busy = true;
		const done = await post(action, fields);
		if (done) {
			await historySettled(); // Choose's sheet may still be closing.
			await reload();
			const ids = done.ids ?? [];
			phoneNotice.show(say(done.affected ?? ids.length), null, ids.length === 0 ? null : () => void undo(ids));
		}
		busy = false;
	}
	async function undo(ids: string[]) {
		phoneNotice.show('Undoing');
		if (await post('uncategorize', ids.map((id) => ['ids', id]))) {
			await reload();
			phoneNotice.show(`Back in To categorize: ${ids.length} ${ids.length === 1 ? 'transaction' : 'transactions'}`);
		}
	}
	function use(id: string, categoryId: string, name: string) {
		const payee = byId.get(id)?.payeeName; // Read now: the row is gone by the time it's said.
		return run('categorize', [['ids', id], ['categoryId', categoryId]], () => `Categorized ${payee ? `${payee} ` : ''}as ${name}`);
	}

	$effect(() => {
		phoneNotice.raised = suggested > 0;
		return () => (phoneNotice.raised = false);
	});
	const list = $derived(
		rows.map((r): PhoneTx => ({
			id: r.id,
			date: r.date,
			name: r.payeeName ?? 'No payee',
			detail: r.notes ? `Uncategorized, ${r.notes}` : 'Uncategorized',
			warn: true,
			amount: m.signedMoney(r.amountPaise, { currency: r.currency }),
			tone: flowToneClass(r.amountPaise),
			aside: r.accountName,
			currency: r.currency
		}))
	);
	function pickGroups(typed: string): PickGroup[] {
		const item = (c: { id: string; name: string }) => ({ key: c.id, label: c.name });
		if (typed !== '') return [{ items: bestMatches(categoryGroups.flatMap((g) => g.categories), (c) => c.name, typed).map(item) }];
		return categoryGroups.map((g) => ({ heading: g.name, items: g.categories.map(item) }));
	}
</script>

{#if total === 0 && rows.length === 0}
	<EmptyState icon="inbox" title="All caught up" text="Every transaction has a category." />
{:else}
	<PhoneTxList rows={list} {todayIso} {more} {failed} {onmore} partial>
		{#snippet under(row)}
			{@const r = byId.get(row.id)}
			<div class="flex gap-2 px-4 pb-2.5">
				{#if r?.suggestedCategoryId}
					<Button variant="outline" class="h-11 min-w-0 flex-1" disabled={busy} onclick={() => void use(r.id, r.suggestedCategoryId!, r.suggestedCategoryName ?? '')}><span class="truncate">Use {r.suggestedCategoryName}</span></Button>
					<Button variant="outline" class="h-11" disabled={busy} onclick={() => (choosing = row.id)}>Choose</Button>
				{:else}
					<Button variant="outline" class="h-11 flex-1" disabled={busy} onclick={() => (choosing = row.id)}>Choose category</Button>
				{/if}
			</div>
		{/snippet}
	</PhoneTxList>
	{#if suggested > 0}
		<div class="sticky -bottom-6 -mx-4 mt-4 -mb-6 border-t border-divider bg-ground px-4 py-2">
			<Button class="h-12 w-full" disabled={busy} onclick={() => void run('applySuggestions', [], (n) => `Categorized ${m.count(n)} ${n === 1 ? 'transaction' : 'transactions'}`)}>{suggested === 1 ? 'Apply 1 suggestion' : `Apply all ${m.count(suggested)} suggestions`}</Button>
		</div>
	{/if}
{/if}

<PhoneFull open={choosing !== null} onback={() => (choosing = null)}>
	<PhonePick
		title="Category"
		placeholder="Search categories"
		groups={pickGroups}
		onback={() => (choosing = null)}
		onpick={(categoryId) => {
			const id = choosing!;
			choosing = null;
			void use(id, categoryId, categoryGroups.flatMap((g) => g.categories).find((c) => c.id === categoryId)?.name ?? '');
		}}
	/>
</PhoneFull>
