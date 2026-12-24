/**
 * phone-select.svelte.ts: rows being selected on a phone (a row held, or Select under the dots). The
 * title bar shows how many, and the two buttons stand where the bar at the bottom was; the page says
 * what they do. Set only by a tap in the browser, so nothing of one person's is ever held on the server.
 */
import type { DotItem } from '$lib/components/phone/PhoneDots.svelte';
import type { Component } from 'svelte';

export interface SelectButton {
	readonly label: string;
	readonly icon: Component<{ size?: number; class?: string }>;
	readonly danger?: boolean;
	readonly disabled?: boolean;
	readonly run: () => void;
}

class PhoneSelect {
	on = $state(false);
	ids = $state.raw<ReadonlySet<string>>(new Set());
	/** The page's: the two buttons, the dots (for one row), and Select all or none. */
	buttons = $state.raw<readonly SelectButton[]>([]);
	dots = $state.raw<readonly DotItem[]>([]);
	full = $state(false);
	busy = $state(false);
	all: (() => void) | null = null;

	get count(): number {
		return this.ids.size;
	}
	start(id?: string): void {
		this.ids = new Set(id ? [id] : []);
		this.on = true;
	}
	stop(): void {
		[this.on, this.ids, this.full, this.busy] = [false, new Set(), false, false];
	}
	toggle(id: string): void {
		const next = new Set(this.ids);
		if (!next.delete(id)) next.add(id);
		this.ids = next;
	}
}

export const phoneSelect = new PhoneSelect();
