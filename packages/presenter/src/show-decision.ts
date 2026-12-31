import { changesTable, planInShort } from "./headlines.ts";
import type { ShownDecision } from "./page-types.ts";
import { type CodeLink, layOut } from "./words.ts";

type Place = NonNullable<ShownDecision["shows"]>[number];

export interface DecisionLinks {
	readonly toCode: CodeLink;
	readonly toPlace: (place: Place) => void;
}

/** What the page must know about where things are. */
export interface ShownParts {
	/** All that they must have had in view before they can agree, and what to call the last of it. */
	readonly mustRead: { readonly end: HTMLElement; readonly what: string };
	/** The first thing said that the owner has not seen. */
	readonly firstNew: HTMLElement | undefined;
}

const linesOf = ({ fromLine, toLine }: Place): string => {
	if (fromLine === undefined) return "";
	return toLine === undefined || toLine === fromLine
		? ` line ${fromLine}`
		: ` lines ${fromLine} to ${toLine}`;
};

/** Fills the page with one decision: the question first, then the code behind it, then what was said. */
export const showDecision = (
	root: HTMLElement,
	decision: ShownDecision,
	links: DecisionLinks = { toCode: () => undefined, toPlace: () => {} },
): ShownParts => {
	const doc = root.ownerDocument;
	const make = (
		name: string,
		className: string,
		...inside: (string | Node)[]
	): HTMLElement => {
		const made = doc.createElement(name);
		if (className) made.className = className;
		made.append(...inside);
		return made;
	};

	const question = make(
		"div",
		"words",
		...layOut(doc, decision.text, links.toCode),
	);

	const places = (decision.shows ?? []).map((place) => {
		const button = make(
			"button",
			"place",
			make("code", "", place.path),
			make("span", "lines", linesOf(place)),
		) as HTMLButtonElement;
		button.type = "button";
		button.addEventListener("click", () => links.toPlace(place));
		return make("li", "", button);
	});

	let firstNew: HTMLElement | undefined;
	const said = (decision.talk ?? []).map(({ from, text, about, isNew }) => {
		const who = make("strong", "", from === "owner" ? "You" : "Your agent");
		const head = make("p", "who", who);
		if (about !== undefined) head.append(` about “${about}”`);
		if (isNew) head.append(" ", make("span", "new", "New"));
		const item = make("li", from, head, ...layOut(doc, text, links.toCode));
		if (isNew) firstNew ??= item;
		return item;
	});

	const { short, index, total } = decision;
	const left = total - index;
	const changes = short?.changes && changesTable(doc, short.changes);
	const { needs, rest } = short ? planInShort(doc, short) : {};

	const part = (title: string, className: string, items: HTMLElement[]) =>
		items.length > 0
			? [make("h2", "", title), make("ul", className, ...items)]
			: [];

	root.replaceChildren(
		make("h1", "", decision.title),
		make(
			"p",
			"progress",
			left > 0 ? `${left} more to agree after this` : "The last thing to agree",
		),
		question,
		...(changes ? [changes, ...part("What was said", "talk", said)] : []),
		...part("The code behind this", "places", places),
		...[needs, rest].flatMap((one) => one ?? []),
		...(changes ? [] : part("What was said", "talk", said)),
	);
	const mustRead = (() => {
		/** The last yes takes in every guess. */
		if (needs && left === 0) return { end: needs, what: "guesses" };
		if (changes) return { end: changes, what: "changes" };
		return { end: question, what: "question" };
	})();
	return { mustRead, firstNew };
};
