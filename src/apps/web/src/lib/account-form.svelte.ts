/**
 * account-form.svelte.ts: an account's own fields as a phone's sheet holds them, the same for Add account
 * and Edit account: figures typed on our own keys (one at a time, `typing` says which), a minus where one
 * makes sense, and the type's optional details.
 */
import { pressKey } from './keypad';

export class AccountForm {
	name = $state('');
	currency = $state('INR');
	date = $state('');
	/** Figures by their form field, without a sign. */
	figures = $state<Record<string, string>>({});
	minus = $state<Record<string, boolean>>({});
	info = $state<Record<string, string>>({});
	/** The figure the keys type into; null while the phone's keyboard is up, or nothing is typed. */
	typing = $state<string | null>(null);
	/** It holds what was there before: the first digit starts a new figure. */
	untyped = $state(false);

	/** A figure's keys: the info ones live with the details. */
	get(key: string): string {
		return key.startsWith('info_') ? (this.info[key.slice(5)] ?? '') : (this.figures[key] ?? '');
	}
	set(key: string, text: string): void {
		if (key.startsWith('info_')) this.info[key.slice(5)] = text;
		else this.figures[key] = text;
	}
	type(key: string): void {
		if (this.typing === key) return;
		this.typing = key;
		this.untyped = this.get(key) !== '';
	}
	key(k: string): void {
		if (this.typing === null) return;
		this.set(this.typing, pressKey(this.untyped && k !== 'del' ? '' : this.get(this.typing), k));
		this.untyped = false;
	}
	clear(): void {
		if (this.typing !== null) this.set(this.typing, '');
		this.untyped = false;
	}
	flip(key: string): void {
		this.minus[key] = !this.minus[key];
	}
	/** As an action takes it: "-250.50", '' for nothing typed. */
	posted(key: string): string {
		const t = this.get(key).replace(/\.$/u, '');
		return t !== '' && this.minus[key] ? `-${t}` : t;
	}
	/** Everything, to tell whether something changed. */
	snapshot(): string {
		const filled = (r: Record<string, string>) => Object.entries(r).filter(([, v]) => v !== '').sort();
		return JSON.stringify([this.name.trim(), this.currency, this.date, filled(this.figures).map(([k]) => [k, this.posted(k)]), filled(this.info)]);
	}
}
