import { settingsPage } from '$lib/server/settings-page';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => settingsPage(event, 'Members', undefined, true);
