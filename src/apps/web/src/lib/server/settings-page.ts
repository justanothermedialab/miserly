/**
 * settings-page.ts: on a phone, Members, Currency rates and Import are pages behind Settings; the window
 * has them on Settings itself, so there these addresses go to it. The same load, and the page's name for
 * the phone's title bar.
 */
import { error, redirect } from '@sveltejs/kit';
import { PHONE_COOKIE } from '$lib/phone-context.svelte';
import { load } from '../../routes/settings/+page.server';

type Event = Parameters<typeof load>[0];
type Data = Exclude<Awaited<ReturnType<typeof load>>, void>;

const SETTINGS = { label: 'Settings', href: '/settings' };
export async function settingsPage(event: { cookies: { get(name: string): string | undefined }; url: URL }, title: string, back = SETTINGS, admin = false): Promise<Data & { phoneBar: { title: string; back: typeof SETTINGS } }> {
	if (event.cookies.get(PHONE_COOKIE) !== '1') throw redirect(303, `/settings${event.url.search}`);
	const data = (await load(event as unknown as Event)) as Data;
	if (admin && !data.isAdmin) throw redirect(303, '/settings');
	return { ...data, phoneBar: { title, back } };
}
/** One member's page; the admin's list only, so no one learns who exists by trying addresses. */
export async function memberPage(event: Parameters<typeof settingsPage>[0], id: string) {
	const data = await settingsPage(event, 'Member', { label: 'Members', href: '/settings/members' }, true);
	const member = data.members.find((m: Data['members'][number]) => m.id === id);
	if (!member) throw error(404, 'Not found');
	return { ...data, member, phoneBar: { ...data.phoneBar, title: member.displayName } };
}
