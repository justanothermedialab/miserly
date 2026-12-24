import { memberPage } from '$lib/server/settings-page';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => memberPage(event, event.params.id);
