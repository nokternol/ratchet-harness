import type { ListedTest } from "../core/index.ts";
import { sectionNamed, withoutSections } from "./outline.ts";

/** Whose word a behaviour rests on. A reason that cannot be checked counts as a guess. */
export type Source = "said" | "found" | "guess";

/** One thing the owner would notice, as the heading of the test that proves it. */
export interface Headline {
	readonly name: string;
	readonly source: Source;
}

export interface PlanChanges {
	readonly gone: string[];
	readonly added: Headline[];
	/** The heading is the same, but not what is under it. */
	readonly altered: string[];
	/** Now left out, and no longer left out. */
	readonly leftOut: string[];
	readonly takenUp: string[];
	/** Lines of the plan that no headline stands for. */
	readonly otherLines: number;
}

/** A plan's words, with the tests it lists. */
export interface ListedPlan {
	readonly plan: string;
	readonly tests: readonly ListedTest[];
}

const BECAUSE = /^\s*[-*]\s+Because:\s*(.*)$/im;
const ITEM = /^[-*]\s+(.+?)\s*$/;
const QUOTED = /["“]([^"”]+)["”]/g;
/** Fewer words than this, such as "yes", could be quoted for anything. */
const LEAST_QUOTED = 3;

const bare = (text: string): string =>
	text
		.replace(/["“”'‘’`]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();

/** Works out whose word this is, from what the owner really said and the files that are really there. */
export const sourceOf = (
	{ entry }: Pick<ListedTest, "entry">,
	said: string,
	isThere: (path: string) => boolean,
): Source => {
	const because = BECAUSE.exec(entry)?.[1]?.trim() ?? "";
	const quotes = [...because.matchAll(QUOTED)].map(([, words = ""]) =>
		bare(words).replace(/[.,;:!?]+$/, ""),
	);
	if (quotes.length > 0) {
		const all = bare(said);
		return quotes.every(
			(words) => words.split(" ").length >= LEAST_QUOTED && all.includes(words),
		)
			? "said"
			: "guess";
	}
	const [path = ""] = because.replaceAll("`", "").split(/[:\s]/);
	return path && isThere(path) ? "found" : "guess";
};

/** What the plan says it will not do. */
export const leftOutOf = (plan: string): string[] =>
	sectionNamed(plan, "left out")
		.split("\n")
		.flatMap((line) => ITEM.exec(line)?.[1] ?? []);

const linesNoHeadlineCovers = (plan: string): string[] =>
	withoutSections(plan, ["tests", "left out"])
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

/** All that is under a heading but its reason, whatever its spacing. */
const detailOf = ({ entry }: ListedTest): string =>
	entry.replace(BECAUSE, "").replace(/\s+/g, " ").trim();

const without = (
	some: readonly string[],
	others: readonly string[],
): string[] => {
	const known = new Set(others);
	return some.filter((one) => !known.has(one));
};

/** What an edit did to a plan. It never takes the editor's word for any of it. */
export const changesBetween = (
	before: ListedPlan,
	now: ListedPlan,
	sourceFor: (test: ListedTest) => Source,
): PlanChanges => {
	const was = new Map(before.tests.map((test) => [test.name, test]));
	const names = now.tests.map(({ name }) => name);
	const [leftBefore, leftNow] = [leftOutOf(before.plan), leftOutOf(now.plan)];
	const [linesBefore, linesNow] = [
		linesNoHeadlineCovers(before.plan),
		linesNoHeadlineCovers(now.plan),
	];
	return {
		gone: without([...was.keys()], names),
		added: now.tests
			.filter(({ name }) => !was.has(name))
			.map((test) => ({ name: test.name, source: sourceFor(test) })),
		altered: now.tests
			.filter((test) => {
				const old = was.get(test.name);
				return old && detailOf(old) !== detailOf(test);
			})
			.map(({ name }) => name),
		leftOut: without(leftNow, [...leftBefore, ...was.keys()]),
		takenUp: without(leftBefore, leftNow),
		otherLines: Math.max(
			without(linesNow, linesBefore).length,
			without(linesBefore, linesNow).length,
		),
	};
};

/** The changes as plain lines, for an agent or a reviewer. */
export const inLines = (changes: PlanChanges): string => {
	const { gone, added, altered, leftOut, takenUp, otherLines } = changes;
	const lines = [
		...gone.map((name) => `- Gone: ${name}`),
		...added.map(
			({ name, source }) =>
				`- New: ${name}${source === "guess" ? " (a guess)" : ""}`,
		),
		...altered.map((name) => `- Same heading, other details: ${name}`),
		...leftOut.map((name) => `- Now left out: ${name}`),
		...takenUp.map((name) => `- No longer left out: ${name}`),
		...(otherLines > 0 ? [`- Other lines changed: ${otherLines}`] : []),
	];
	return lines.join("\n") || "- Nothing";
};
