import { createHash } from "node:crypto";

/** One thing the owner must decide, as the plan file puts it. */
export interface PlanDecision {
	readonly title: string;
	/** What the owner reads. */
	readonly text: string;
	/** Files and lines to show beside it, such as "src/a.ts:3-9". */
	readonly shows: readonly string[];
	/** Changes with any word of it or of the lines it shows, so that agreement never carries over to other words. */
	readonly mark: string;
}
export type DecisionsReading =
	| { readonly ok: true; readonly decisions: readonly PlanDecision[] }
	| { readonly ok: false; readonly problem: string };

const TITLE = /^#{2,6}\s+(.+?)\s*$/;
const SHOW = /^\s*-\s*Show:\s*`?([^`]+?)`?\s*$/i;
const NONE = /^none\b/i;

const readOne = (
	block: string,
	textAt: (show: string) => string,
): PlanDecision => {
	const [first = "", ...lines] = block.split("\n");
	const title = TITLE.exec(first)?.[1] ?? "";
	const shows = lines.flatMap((line) => SHOW.exec(line)?.[1] ?? []);
	const text = lines
		.filter((line) => !SHOW.test(line))
		.join("\n")
		.trim();
	const mark = createHash("sha256")
		.update(JSON.stringify([title, text, shows.map(textAt)]))
		.digest("hex");
	return { title, text, shows, mark };
};

/** Reads what is under Decisions. "None" is an answer; nothing at all is not. */
export const readDecisions = (
	section: string,
	/** The text that a Show line leads to. */
	textAt: (show: string) => string = (show) => show,
): DecisionsReading => {
	const fault = (problem: string) => ({ ok: false, problem }) as const;
	const blocks = section
		.split(/^(?=#{2,6}\s)/m)
		.filter((block) => TITLE.test(block.split("\n")[0] ?? ""));
	if (blocks.length === 0)
		return NONE.test(section)
			? { ok: true, decisions: [] }
			: fault(
					'Give each decision under Decisions a heading of its own, such as "### Long totals". If there are none, write "None"',
				);
	const decisions = blocks.map((block) => readOne(block, textAt));
	const empty = decisions.find(({ text }) => !text);
	if (empty) return fault(`The decision "${empty.title}" says nothing`);
	const titles = decisions.map(({ title }) => title);
	const twice = titles.find((title, i) => titles.indexOf(title) !== i);
	if (twice) return fault(`Two decisions are called "${twice}"`);
	return { ok: true, decisions };
};
