<!--
	PhoneBulk.svelte: what can be done with the rows selected on a phone, on Transactions and in an account
	(the set): Set category and Delete stand where the bar was, and for one row the dots have Duplicate and,
	in an account, Move up and down within its day. What was done has Undo in its message.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Tag, Trash2 } from '@lucide/svelte';
	import { useMoney } from '$lib/format-context';
	import { bestMatches } from '$lib/match';
	import { actOnRow, postAction, type RowAct } from '$lib/phone-edit.svelte';
	import { backCloses, historySettled } from '$lib/phone-history.svelte';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { refreshInPlace } from '$lib/phone-refresh';
	import { phoneSelect } from '$lib/phone-select.svelte';
	import type { DotItem } from './PhoneDots.svelte';
	import PhoneFull from './PhoneFull.svelte';
	import PhonePick, { type PickGroup } from './PhonePick.svelte';

	let {
		ids,
		every,
		categoryGroups,
		row,
		move,
		closed = false
	}: {
		/** The rows listed now. */
		ids: readonly string[];
		/** Every row of the list, once the pages not scrolled to are here. */
		every: () => Promise<readonly string[]>;
		categoryGroups: readonly { name: string; kind: string; categories: readonly { id: string; name: string }[] }[];
		/** One row, as Duplicate needs it; null when it can't be copied. */
		row: (id: string) => RowAct | null;
		/** In an account: whether a row of the same day lies that way, and moving it. */
		move?: { can: (id: string, way: 'up' | 'down') => boolean; run: (id: string, way: 'up' | 'down') => Promise<void> };
		/** Only a category changes in a closed account. */
		closed?: boolean;
	} = $props();
	const m = useMoney();
	let choosing = $state(false);

	backCloses(() => phoneSelect.on, () => phoneSelect.stop());
	onDestroy(() => phoneSelect.stop());
	const only = $derived(phoneSelect.count === 1 ? [...phoneSelect.ids][0]! : null);

	$effect(() => {
		phoneSelect.buttons = [
			{ label: 'Set category', icon: Tag, run: () => (choosing = true) },
			{ label: 'Delete', icon: Trash2, danger: true, disabled: closed, run: () => void remove() }
		];
	});
	$effect(() => {
		const copy = only === null || closed ? null : row(only);
		const dots: DotItem[] = copy ? [{ label: 'Duplicate', icon: 'copy', run: () => void duplicate(copy) }] : [];
		if (only !== null && move && !closed)
			for (const [way, label] of [['up', 'Move up in the day'], ['down', 'Move down in the day']] as const) if (move.can(only, way)) dots.push({ label, icon: way, run: () => void shift(only, way) });
		phoneSelect.dots = dots;
	});
	$effect(() => {
		phoneSelect.full = ids.length > 0 && ids.every((id) => phoneSelect.ids.has(id));
		phoneSelect.all = () => {
			if (phoneSelect.full) return void (phoneSelect.ids = new Set());
			void every().then((all) => phoneSelect.on && (phoneSelect.ids = new Set(all)));
		};
	});

	const rows = (n: number) => `${m.count(n)} ${n === 1 ? 'transaction' : 'transactions'}`;
	async function run(what: () => Promise<void>) {
		if (phoneSelect.busy) return;
		phoneSelect.busy = true;
		try {
			await what();
		} catch {
			phoneNotice.show("Not done: this phone can't reach Miserly");
		} finally {
			phoneSelect.busy = false;
		}
	}
	/** The rows go back to a plain list before it is read again. */
	async function finish() {
		phoneSelect.stop();
		await historySettled();
		await refreshInPlace();
	}
	const chosen = () => [...phoneSelect.ids].map((id) => ['ids', id] as const);
	const remove = () =>
		run(async () => {
			const a = await postAction('/transactions?/bulkTx', [['op', 'delete'], ...chosen()]);
			if (!a.ok) return phoneNotice.show(a.errors._ ?? 'Not deleted. Try again');
			const [gone, left] = [a.data.deletedIds as string[], Number(a.data.skippedHidden ?? 0)];
			const shut = phoneSelect.count - gone.length - left;
			await finish();
			const why = (left === 0 ? '' : `. ${left} ${left === 1 ? 'transfer was' : 'transfers were'} left: the other half is in an account you can't see`) + (shut > 0 ? `. ${m.count(shut)} stayed: a closed account's rows don't change` : '');
			if (gone.length === 0) return phoneNotice.show(`Nothing deleted${why}`);
			phoneNotice.bulk(`Deleted ${rows(gone.length)}${why}`, { doing: `Bringing back ${rows(gone.length)}`, done: `Brought back ${rows(gone.length)}`, failed: 'Not brought back' }, '/transactions?/restoreBulkTx', gone.map((id) => ['ids', id]));
		});
	const setCategory = (id: string) =>
		run(async () => {
			const a = await postAction('/transactions?/bulkTx', [['op', 'setCategory'], ['categoryId', id], ...chosen()]);
			if (!a.ok) return phoneNotice.show(a.errors._ ?? 'Not saved. Try again');
			const [n, skipped, before] = [Number(a.data.affected), Number(a.data.skippedTransfers ?? 0), a.data.previous as { id: string; categoryId: string | null }[]];
			await finish();
			const name = id === '' ? 'no category' : (cats.find((c) => c.id === id)?.name ?? 'the category');
			const why = skipped === 0 ? '' : `. ${skipped} ${skipped === 1 ? 'transfer takes' : 'transfers take'} no category`;
			if (before.length === 0) return phoneNotice.show(n === 0 ? `Nothing changed${why}` : `Set ${name} on ${rows(n)}${why}`);
			phoneNotice.bulk(`Set ${name} on ${rows(n)}${why}`, { doing: 'Undoing', done: `Set back ${rows(n)}`, failed: 'Not undone' }, '/transactions?/restoreCategoriesTx', [['setTo', id], ...before.flatMap((p) => [['ids', p.id], ['was', p.categoryId ?? '']] as const)], before.map((p) => p.id));
		});
	const duplicate = (r: RowAct) =>
		run(async () => {
			phoneSelect.stop();
			await historySettled();
			await actOnRow('duplicate', r);
		});
	const shift = (id: string, way: 'up' | 'down') => run(() => move!.run(id, way));

	const cats = $derived(categoryGroups.flatMap((g) => g.categories));
	const groups = (typed: string): PickGroup[] => {
		const item = (c: { id: string; name: string }) => ({ key: c.id, label: c.name });
		return typed ? [{ items: bestMatches(cats, (c) => c.name, typed).map(item) }] : [{ items: [{ key: '', label: 'Uncategorized' }] }, ...[...categoryGroups].sort((a, b) => Number(b.kind === 'spending') - Number(a.kind === 'spending')).map((g) => ({ heading: g.name, items: g.categories.map(item) }))];
	};
</script>

<PhoneFull open={choosing} onback={() => (choosing = false)}>
	<PhonePick
		title={`Category for ${m.count(phoneSelect.count)}`}
		placeholder="Search categories"
		{groups}
		first
		onback={() => (choosing = false)}
		onpick={(id) => {
			choosing = false;
			void historySettled().then(() => setCategory(id));
		}}
	/>
</PhoneFull>
