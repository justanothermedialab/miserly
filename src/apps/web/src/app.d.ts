// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			user: import('$lib/server/auth/session').AuthedUser | null;
		}
		// interface PageData {}
		interface PageState {
			/** A full sheet is open on the phone: the phone's Back closes it. */
			sheet?: boolean;
			/** What was typed on the phone's Search page, for Back from a result. */
			search?: string;
		}
		// interface Platform {}
	}
}

export {};
