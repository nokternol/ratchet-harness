import type { ShownDecision } from "./page-types.ts";

type Short = NonNullable<ShownDecision["short"]>;
type Changes = NonNullable<Short["changes"]>;
type Source = Short["settled"][number]["source"];

interface Row {
	readonly kind: string;
	readonly name: string;
	readonly source?: Source;
	/** How it is coloured. The word in front always says the same. */
	readonly tone?: "less" | "more";
}

const SOURCES: Readonly<Record<Source, string>> = {
	said: "You said",
	found: "In the project",
	guess: "Guess",
};

const element = (
	doc: Document,
	name: string,
	className: string,
	...inside: (string | Node)[]
): HTMLElement => {
	const made = doc.createElement(name);
	if (className) made.className = className;
	made.append(...inside);
	return made;
};

/** One line for each headline: what became of it, what it says, and whose word it rests on. */
const tableOf = (doc: Document, rows: readonly Row[]): HTMLElement =>
	element(
		doc,
		"table",
		"headlines",
		element(
			doc,
			"tbody",
			"",
			...rows.map(({ kind, name, source, tone = "" }) => {
				const head = element(doc, "th", tone, kind);
				head.setAttribute("scope", "row");
				const from = source
					? [element(doc, "span", `source ${source}`, SOURCES[source])]
					: [];
				return element(
					doc,
					"tr",
					"",
					head,
					element(doc, "td", "", name),
					element(doc, "td", "", ...from),
				);
			}),
		),
	);

const rowsOf = (
	kind: string,
	names: readonly string[],
	tone?: Row["tone"],
): Row[] => names.map((name) => ({ kind, name, ...(tone && { tone }) }));

/** All that is different from when they last looked. Every line shows, whatever reason the agent gave for it. */
export const changesTable = (doc: Document, changes: Changes): HTMLElement => {
	const { otherLines } = changes;
	const rows = [
		...rowsOf("Gone", changes.gone, "less"),
		...changes.added.map((one): Row => ({ kind: "New", tone: "more", ...one })),
		...rowsOf("Altered", changes.altered),
		...rowsOf("Won’t do", changes.leftOut, "less"),
		...rowsOf("Back in", changes.takenUp, "more"),
		...rowsOf("New question", changes.asked),
		...rowsOf("Not asked", changes.notAsked),
	];
	const others =
		otherLines > 0
			? `${otherLines} other ${otherLines === 1 ? "line" : "lines"} of the plan changed. The tab “Changes to the plan” marks every one.`
			: "";
	return element(
		doc,
		"section",
		"changes",
		element(doc, "h2", "", "Since you last looked"),
		...(rows.length > 0 ? [tableOf(doc, rows)] : []),
		...(others ? [element(doc, "p", "hint", others)] : []),
	);
};

/** The plan as headlines: what still needs them, and the rest folded away. */
export const planInShort = (
	doc: Document,
	{ questions, guesses, settled, leftOut }: Short,
): { readonly needs?: HTMLElement; readonly rest?: HTMLElement } => {
	const open = [
		...rowsOf("Question", questions),
		...guesses.map((name): Row => ({ kind: "Guess", name })),
	];
	const others = [
		...settled.map((one): Row => ({ kind: "Does", ...one })),
		...rowsOf("Won’t do", leftOut),
	];
	const title =
		questions.length > 0 ? "What still needs you" : "What your agent guessed";
	return {
		...(open.length > 0 && {
			needs: element(
				doc,
				"section",
				"needs",
				element(doc, "h2", "", title),
				tableOf(doc, open),
			),
		}),
		...(others.length > 0 && {
			rest: element(
				doc,
				"details",
				"rest",
				element(
					doc,
					"summary",
					"",
					`The rest of the plan in ${others.length} ${others.length === 1 ? "line" : "lines"}`,
				),
				tableOf(doc, others),
			),
		}),
	};
};
