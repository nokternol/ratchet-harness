import { vi } from "vitest";
import { replyBox } from "../../packages/presenter/src/reply-box.ts";
import { aWindowBody } from "./a-decision.ts";
import { handsOn } from "./a-page.ts";

/** A reply box in a fresh window with the cursor in it, and what it was told to send. */
export const aReplyBox = () => {
	const shown = aWindowBody();
	const send = vi.fn<(words: string) => void>();
	const change = vi.fn<() => void>();
	const box = replyBox(shown.body.ownerDocument, { send, change });
	shown.body.append(box.element);
	box.start();
	return {
		...box,
		...handsOn(shown),
		send,
		change,
		/** What the text area is called, to someone who cannot see it. */
		label: () => shown.body.querySelector("textarea")?.labels[0]?.textContent,
	};
};
