import { expect, it } from "vitest";
import { aReplyBox } from "../support/a-reply-box.ts";

/** A box with these words typed in it. */
const holding = (words: string) => {
	const box = aReplyBox();
	box.types(words);
	return box;
};

it("sends the words on Enter", () => {
	const box = holding("Why now?");
	box.presses("Enter");
	expect(box.send.mock.calls).toEqual([["Why now?"]]);
});

it("sends the words with the button", () => {
	const box = holding("Why now?");
	box.clicks("Send reply");
	expect(box.send.mock.calls).toEqual([["Why now?"]]);
});

it("sends the words without the space around them", () => {
	const box = holding("  Why?\n");
	box.presses("Enter");
	expect(box.send.mock.calls).toEqual([["Why?"]]);
});

it.each(["", "  \n"])("sends nothing for %j", (words) => {
	const box = holding(words);
	box.presses("Enter");
	expect(box.send).not.toHaveBeenCalled();
});

it("keeps Shift+Enter for a new line", () => {
	const box = holding("Why now?");
	box.presses("Enter", { shiftKey: true });
	expect(box.send).not.toHaveBeenCalled();
});

it("waits while a letter is being composed", () => {
	const box = holding("Why now?");
	box.presses("Enter", { isComposing: true });
	expect(box.send).not.toHaveBeenCalled();
});

it("is empty once the words are sent", () => {
	const box = holding("Why now?");
	box.presses("Enter");
	expect(box.typed()).toBe("");
});

it("keeps the words when they leave it with Escape", () => {
	const box = holding("Why now?");
	box.presses("Escape");
	expect([box.isReplying(), box.typed()]).toEqual([false, "Why now?"]);
});

it("adds given words after those that are there", () => {
	const box = holding("First");
	box.start("second");
	expect(box.typed()).toBe("First\nsecond");
});

it("says what to type", () => {
	expect(aReplyBox().label()).toContain("Your reply");
});
