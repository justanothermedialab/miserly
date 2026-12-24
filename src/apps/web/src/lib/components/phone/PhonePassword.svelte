<!--
	PhonePassword.svelte: Change password on a phone (the set), from the menu's foot. /change-password answers
	a change with a redirect, and the end of the session with one to sign-in, so it is posted here rather than
	through PhonePost, which takes any redirect for signed out.
-->
<script lang="ts">
	import { deserialize } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { redirectDestination } from '$lib/forms';
	import { focusFirst } from '$lib/phone-focus';
	import { phoneNotice } from '$lib/phone-notice.svelte';
	import { historySettled } from '$lib/phone-history.svelte';
	import { TEXT_LIMITS } from '$lib/text-limits';
	import PhoneField from './PhoneField.svelte';
	import PhoneForm from './PhoneForm.svelte';

	let { open = $bindable(false), username }: { open?: boolean; username: string } = $props();
	type Field = 'current' | 'next' | 'again';
	let [current, next, again] = $state(['', '', '']);
	let [currentInput, nextInput, againInput] = $state<(HTMLInputElement | null)[]>([null, null, null]);
	let errors = $state.raw<Partial<Record<Field, string>>>({});
	let problem = $state.raw<{ title: string; text: string } | null>(null);
	let busy = $state(false);
	$effect(() => {
		if (!open) return;
		[current, next, again, errors, problem] = ['', '', '', {}, null];
		focusFirst(() => currentInput);
	});
	/** One message comes back; it goes under the field it is about. */
	const placeOf = (said: string): Field => (/current/iu.test(said) ? 'current' : /match/iu.test(said) ? 'again' : 'next');
	const wrong = (f: Field, text: string) => {
		errors = { [f]: text };
		({ current: currentInput, next: nextInput, again: againInput })[f]?.focus();
	};
	async function save() {
		if (busy) return;
		[errors, problem] = [{}, null];
		if (current === '') return wrong('current', 'Type your current password');
		if (next === '') return wrong('next', 'Type a new password');
		if (next !== again) return wrong('again', 'The two new passwords are different');
		busy = true;
		const body = new FormData();
		for (const [k, v] of [['currentPassword', current], ['newPassword', next], ['confirmPassword', again]]) body.append(k!, v!);
		try {
			const res = await fetch('/change-password', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
			const r = deserialize<Record<string, unknown>, { message?: string }>(await res.text());
			if (r.type === 'redirect' && new URL(r.location, page.url).pathname === '/signin') {
				open = false;
				await historySettled();
				await goto(redirectDestination(r.location, page.url));
			} else if (r.type === 'redirect' || r.type === 'success') {
				open = false;
				phoneNotice.show('Password changed. Your other devices are signed out');
			} else if (r.type === 'failure' && r.data?.message) wrong(placeOf(r.data.message), r.data.message);
			else problem = { title: 'Not saved.', text: 'Try again.' };
		} catch {
			problem = { title: "Not saved: this phone can't reach Miserly.", text: 'What you typed is still here. Try again once it can.' };
		} finally {
			busy = false;
		}
	}
	const clear = (f: Field) => {
		if (errors[f]) errors = {};
		problem = null;
	};
</script>

<PhoneForm bind:open title="Change password" onsave={() => void save()} dirty={current + next + again !== ''} {busy} {problem} askTitle="Throw this away?" ask="Your password stays as it is.">
	<!-- Not seen: it tells a password manager whose password is changing. -->
	<input type="text" name="username" autocomplete="username" value={username} readonly hidden />
	<PhoneField label="Current password" input="password" autocomplete="current-password" bind:value={current} bind:ref={currentInput} error={errors.current} enterkeyhint="next" oninput={() => clear('current')} onenter={() => nextInput?.focus()} />
	<PhoneField label="New password" input="password" autocomplete="new-password" bind:value={next} bind:ref={nextInput} error={errors.next} placeholder="At least 10 characters" maxlength={TEXT_LIMITS.password} enterkeyhint="next" oninput={() => clear('next')} onenter={() => againInput?.focus()} />
	<PhoneField label="New password again" input="password" autocomplete="new-password" bind:value={again} bind:ref={againInput} error={errors.again} maxlength={TEXT_LIMITS.password} oninput={() => clear('again')} onenter={() => void save()} />
	<p class="px-4 pt-1.5 text-body text-text-muted">Not your username.</p>
</PhoneForm>
