import { type Editor, MarkdownRenderChild, Plugin, requestUrl } from 'obsidian';
import { type Answer, type Line, keyOf, money, readAnswer, readBlock, together } from './read';

const API = 'https://skiptherest.com/api/cost';
const KEEP = 500;

const EXAMPLE = '```software-cost\npeople: 5\n- Calendly\n- Pipedrive\n- Zoho Books: 1\n```\n';

export default class SoftwareCostPlugin extends Plugin {
	private answers: Record<string, Answer> = {};
	private shown = new Set<CostBlock>();

	async onload(): Promise<void> {
		const kept = (await this.loadData()) as { answers?: Record<string, Answer> } | null;
		this.answers = kept?.answers ?? {};

		this.registerMarkdownCodeBlockProcessor('software-cost', (source, el, ctx) => {
			ctx.addChild(new CostBlock(el, this, readBlock(source)));
		});

		this.addCommand({
			id: 'insert-list',
			name: 'Insert a list of tools',
			editorCallback: (editor: Editor) => {
				const before = editor.getCursor('from').ch > 0 ? '\n' : '';
				editor.replaceSelection(before + EXAMPLE);
			},
		});
	}

	answerTo(line: Line): Answer | undefined {
		return this.answers[keyOf(line)];
	}

	show(block: CostBlock): void {
		this.shown.add(block);
	}

	hide(block: CostBlock): void {
		this.shown.delete(block);
	}

	/** Only ever called by a press on the button. Returns how many tools got no answer. */
	async lookUp(lines: Line[]): Promise<number> {
		let failed = 0;
		for (const line of lines) {
			try {
				const query = new URLSearchParams({ tool: line.tool, people: String(line.people) });
				const response = await requestUrl({ url: `${API}?${query.toString()}`, throw: false });
				const body: unknown = response.json;
				if (response.status >= 500 || response.status === 429 || typeof body !== 'object' || body === null) throw new Error();
				this.answers[keyOf(line)] = readAnswer(body, new Date().toISOString().slice(0, 10));
			} catch {
				failed++;
			}
		}
		this.answers = Object.fromEntries(
			Object.entries(this.answers)
				.sort(([, a], [, b]) => b.asked.localeCompare(a.asked))
				.slice(0, KEEP),
		);
		await this.saveData({ answers: this.answers });
		for (const block of this.shown) block.draw();
		return failed;
	}
}

class CostBlock extends MarkdownRenderChild {
	private busy = false;
	private failed = 0;

	constructor(
		containerEl: HTMLElement,
		private plugin: SoftwareCostPlugin,
		private lines: Line[],
	) {
		super(containerEl);
	}

	onload(): void {
		this.containerEl.addClass('software-cost');
		this.plugin.show(this);
		this.draw();
	}

	onunload(): void {
		this.plugin.hide(this);
	}

	draw(): void {
		const el = this.containerEl;
		el.empty();
		if (!this.lines.length) {
			el.createEl('p', { text: 'Write "people: 5" and then one tool on each line.', cls: 'software-cost-small' });
			return;
		}

		const table = el.createEl('table');
		const head = table.createTHead().insertRow();
		for (const text of ['Tool', 'People', 'Cost']) head.createEl('th', { text });
		const body = table.createTBody();
		const answers = this.lines.map((line) => this.plugin.answerTo(line));
		this.lines.forEach((line, i) => this.drawRow(body.insertRow(), line, answers[i]));

		this.drawFoot(el.createDiv({ cls: 'software-cost-foot' }), answers);
	}

	private drawRow(row: HTMLTableRowElement, line: Line, answer: Answer | undefined): void {
		const tool = row.insertCell();
		if (answer?.page) tool.createEl('a', { text: answer.name ?? line.tool, href: answer.page, cls: 'external-link' });
		else tool.setText(answer?.name ?? line.tool);
		row.insertCell().setText(String(line.people));

		const cost = row.insertCell();
		if (!answer) cost.createSpan({ text: 'Not looked up yet', cls: 'software-cost-small' });
		else if (answer.choices) cost.setText(`Write which one: ${answer.choices.join(', ')}.`);
		else if (answer.unknown) cost.createSpan({ text: 'We have no price for this one', cls: 'software-cost-small' });
		else {
			cost.setText(answer.says ?? 'No price found for this many people');
			const more = answer.says ? answer.plan && `Plan: ${answer.plan}` : answer.how;
			if (more) cost.createDiv({ text: more, cls: 'software-cost-small' });
			if (answer.maker) {
				const seen = cost.createDiv({ cls: 'software-cost-small' });
				seen.appendText('Seen at ');
				seen.createEl('a', { text: 'the maker', href: answer.maker, cls: 'external-link' });
				if (answer.seen) seen.appendText(` on ${answer.seen}`);
			}
		}
	}

	private drawFoot(foot: HTMLElement, answers: (Answer | undefined)[]): void {
		const { sums, missing } = together(answers);
		if (sums.length) {
			foot.createEl('strong', { text: `Together ${sums.map((s) => money(s.month, s.currency)).join(' + ')} a month` });
			if (missing) foot.createSpan({ text: `without ${missing} of ${answers.length}`, cls: 'software-cost-small' });
		}
		if (this.failed) foot.createSpan({ text: 'Not every answer came. Try again in a minute.', cls: 'software-cost-small' });

		const asked = answers.some(Boolean);
		const button = foot.createEl('button', { text: this.busy ? 'Looking up...' : asked ? 'Look up again' : 'Look up prices' });
		button.disabled = this.busy;
		this.registerDomEvent(button, 'click', () => {
			void this.lookUp();
		});
	}

	private async lookUp(): Promise<void> {
		this.busy = true;
		this.failed = 0;
		this.draw();
		try {
			this.failed = await this.plugin.lookUp(this.lines);
		} finally {
			this.busy = false;
			this.draw();
		}
	}
}
