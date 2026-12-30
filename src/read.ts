/** What stands in the block, and what the answers add up to. Nothing here knows Obsidian, so it can be tested alone. */

export interface Line {
	tool: string;
	people: number;
}

export interface Answer {
	/** The day we asked, 2026-12-30. */
	asked: string;
	name?: string;
	page?: string;
	says?: string;
	plan?: string;
	how?: string;
	month?: number;
	currency?: string;
	maker?: string;
	seen?: string;
	/** Names to choose from when one word is the name of more tools. */
	choices?: string[];
	unknown?: boolean;
}

const MOST = 10000;

function count(text: string): number | null {
	const n = Number(text);
	return Number.isInteger(n) && n >= 1 && n <= MOST ? n : null;
}

/** "people: 5", then one tool a line. "- Calendly: 3" gives one tool its own number. */
export function readBlock(source: string): Line[] {
	let people = 1;
	const lines: { tool: string; own: number | null }[] = [];
	for (const raw of source.split('\n')) {
		const text = raw.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim();
		if (!text || text.startsWith('#')) continue;
		const everybody = /^people\s*:\s*(\S+)$/i.exec(text);
		if (everybody) {
			people = count(everybody[1] ?? '') ?? people;
			continue;
		}
		const own = /^(.+?)\s*:\s*(\d+)$/.exec(text);
		lines.push({ tool: own?.[1] ?? text, own: own ? count(own[2] ?? '') : null });
	}
	return lines.map(({ tool, own }) => ({ tool, people: own ?? people }));
}

export function keyOf({ tool, people }: Line): string {
	return `${tool.toLowerCase()}|${people}`;
}

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value ? value : undefined;
}

function address(value: unknown): string | undefined {
	const found = text(value);
	return found?.startsWith('https://') ? found : undefined;
}

function record(value: unknown): Record<string, unknown> {
	return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/** Takes only what we show out of an answer, whatever else is in it. */
export function readAnswer(body: unknown, asked: string): Answer {
	const data = record(body);
	const error = text(data.error);
	if (error) {
		const choices = [...error.matchAll(/([^,:()]+) \(([a-z0-9-]+), in [a-z0-9-]+\)/g)].map((m) => (m[1] ?? '').replace(/^ *and /, '').trim());
		return choices.length ? { asked, choices } : { asked, unknown: true };
	}
	const costs = record(data.costs);
	const seen = record(Array.isArray(costs.seen_at) ? costs.seen_at[0] : undefined);
	const says = text(costs.says);
	return {
		asked,
		name: text(data.name),
		page: address(data.page),
		says: says === 'not known' ? undefined : says,
		plan: text(costs.plan),
		how: text(costs.how),
		month: typeof costs.a_month === 'number' ? costs.a_month : undefined,
		currency: text(costs.currency)?.toUpperCase(),
		maker: address(seen.page),
		seen: text(seen.seen),
	};
}

/** What the known prices are together, per currency, and how many tools are not in it. */
export function together(answers: (Answer | undefined)[]): { sums: { currency: string; month: number }[]; missing: number } {
	const sums = new Map<string, number>();
	let missing = 0;
	for (const answer of answers) {
		if (answer?.month === undefined) missing++;
		else {
			const currency = answer.currency ?? 'USD';
			sums.set(currency, (sums.get(currency) ?? 0) + answer.month);
		}
	}
	return { sums: [...sums].map(([currency, month]) => ({ currency, month })), missing };
}

export function money(amount: number, currency: string): string {
	try {
		const whole = Number.isInteger(amount);
		return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
	} catch {
		return `${amount} ${currency}`;
	}
}
