import { vi } from "vitest";
import { askBox } from "../../packages/presenter/src/ask-box.ts";
import { aWindowBody } from "./a-decision.ts";
import { handsOn } from "./a-page.ts";

/** An open ask box in a fresh window, with what it was told to say. */
export const anAskBox = () => {
	const shown = aWindowBody();
	const root = shown.body.ownerDocument.createElement("main");
	shown.body.append(root);
	const send = vi.fn<(question: string) => void>();
	const cancel = vi.fn<() => void>();
	askBox(root, { send, cancel });
	return {
		...handsOn(shown),
		send,
		cancel,
		/** What the text area is called, to someone who cannot see it. */
		label: () => shown.body.querySelector("textarea")?.labels[0]?.textContent,
		/** The tag of the element that has the focus. */
		focused: () => shown.body.ownerDocument.activeElement?.tagName,
	};
};
