import type { ShownDecision } from "./page-types.ts";

/** Fills the page with one decision. Its words go in as text only, so none can run as code. */
export const showDecision = (
	root: HTMLElement,
	decision: ShownDecision,
): void => {
	const element = (name: string, ...inside: (string | Node)[]) => {
		const made = root.ownerDocument.createElement(name);
		made.append(...inside);
		return made;
	};

	const words = element("div", decision.text);
	words.className = "words";

	const agree = element("button", "Agree");

	const reply = element("button", "Reply");
	reply.setAttribute("aria-keyshortcuts", "r");

	root.replaceChildren(
		element("p", `${decision.index} of ${decision.total}`),
		element("h1", decision.title),
		words,
		agree,
		reply,
	);
};
