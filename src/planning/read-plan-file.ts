/** A plan file, read: the owner's own words, the plan made from them, and what they must decide. */
export type PlanFileReading =
	| {
			readonly ok: true;
			readonly ask: string;
			/** Everything but the ask and the decisions. */
			readonly plan: string;
			/** What is under Decisions. Missing until someone has looked for them. */
			readonly decisions?: string;
	  }
	| { readonly ok: false; readonly problem: string };

interface Heading {
	readonly level: number;
	readonly title: string;
	readonly index: number;
}
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*))?$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** Every heading, passing over the lines of a code block, where a # is no heading. */
const listHeadings = (lines: readonly string[]): readonly Heading[] => {
	const headings: Heading[] = [];
	let openFence = "";
	for (const [index, line] of lines.entries()) {
		const [, fence = "", rest = ""] = FENCE.exec(line) ?? [];
		if (openFence) {
			if (fence.startsWith(openFence) && !rest.trim()) openFence = "";
			continue;
		}
		/** Backticks with more backticks after them are code within a line. */
		if (fence && !(fence.startsWith("`") && rest.includes("`"))) {
			openFence = fence;
			continue;
		}
		const [, hashes, title = ""] = HEADING.exec(line) ?? [];
		if (hashes)
			headings.push({ level: hashes.length, title: title.trim(), index });
	}
	return headings;
};

/** The lines under the one heading of this name, down to the next heading as high. */
const sectionOf = (lines: readonly string[], name: string) => {
	const headings = listHeadings(lines);
	const [found, another] = headings.filter(
		({ title }) => title.toLowerCase() === name,
	);
	if (another) return "twice";
	if (!found) return undefined;
	const next = headings.find(
		({ index, level }) => index > found.index && level <= found.level,
	);
	const end = next?.index ?? lines.length;
	return {
		text: lines
			.slice(found.index + 1, end)
			.join("\n")
			.trim(),
		rest: [...lines.slice(0, found.index), ...lines.slice(end)],
	};
};

/** Takes the owner's request, under the heading Ask, and the decisions, under Decisions, apart from the plan. */
export const readPlanFile = (text: string): PlanFileReading => {
	const fault = (problem: string) => ({ ok: false, problem }) as const;
	const ask = sectionOf(text.split(/\r?\n/), "ask");
	if (ask === "twice")
		return fault(
			"More than one heading says Ask. Keep the one over your own request",
		);
	if (!ask) return fault("No heading says Ask. Put your own request under one");
	if (!ask.text)
		return fault(
			"There is nothing under the Ask heading. Put your own request there",
		);
	const decisions = sectionOf(ask.rest, "decisions");
	if (decisions === "twice")
		return fault("More than one heading says Decisions. Keep one");
	const plan = (decisions?.rest ?? ask.rest).join("\n").trim();
	if (!plan)
		return fault(
			"There is no plan. Everything outside the Ask heading is the plan",
		);
	return {
		ok: true,
		ask: ask.text,
		plan,
		...(decisions && { decisions: decisions.text }),
	};
};
