import { Window } from "happy-dom";
import { assert, onTestFinished, vi } from "vitest";
import type { ShownDecision } from "../../packages/presenter/src/page-types.ts";

/** One decision as the harness sends it, with only what a test cares about changed. */
export const aDecision = (
	given: Partial<ShownDecision> = {},
): ShownDecision => ({
	type: "SET_DECISION",
	id: 7,
	index: 2,
	total: 5,
	title: "Where sessions live",
	text: "Sessions move to the database.\n\nEveryone is signed out once.",
	...given,
});

/** An element of the global document, taken away with all that listens to it after the test. */
const inGlobalDocument = () => {
	const body = document.createElement("div");
	document.body.append(body);
	const listening = vi.spyOn(document, "addEventListener");
	onTestFinished(() => {
		for (const [type, hear, options] of listening.mock.calls)
			document.removeEventListener(type, hear, options);
		listening.mockRestore();
		body.remove();
	});
	return { body };
};

/**
 * An empty element to fill, gone after the test: in the global document where
 * the test has one, else the body of a fresh window.
 */
export const aWindowBody = (): { readonly body: HTMLElement } => {
	if (typeof document !== "undefined") return inGlobalDocument();
	const window = new Window();
	onTestFinished(() => window.happyDOM.close());
	const isElement = (node: unknown): node is HTMLElement =>
		node instanceof window.HTMLElement;
	const body: unknown = window.document.body;
	assert(isElement(body));
	return { body };
};
