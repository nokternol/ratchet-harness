import { expect, it } from "vitest";
import { anAskBox } from "../support/an-ask-box.ts";

/** A box with these words typed in it. */
const holding = (words: string) => {
	const box = anAskBox();
	box.types(words);
	return box;
};

it("sends the question on Enter", () => {
	const box = holding("Why now?");
	box.presses("Enter");
	expect(box.send.mock.calls).toEqual([["Why now?"]]);
});

it("sends the question with the button", () => {
	const box = holding("Why now?");
	box.clicks("Send");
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

it("stays open when there is nothing to send", () => {
	const box = holding("");
	box.presses("Enter");
	expect(box.isAsking()).toBe(true);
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

it("is ready to type in", () => {
	expect(anAskBox().focused()).toBe("TEXTAREA");
});

it("goes once the question is sent", () => {
	const box = holding("Why now?");
	box.presses("Enter");
	expect(box.isAsking()).toBe(false);
});

it.each([
	["Escape", (box: ReturnType<typeof anAskBox>) => box.presses("Escape")],
	["the button", (box: ReturnType<typeof anAskBox>) => box.clicks("Cancel")],
])("goes when cancelled with %s", (_, cancel) => {
	const box = anAskBox();
	cancel(box);
	expect(box.isAsking()).toBe(false);
});

it("says that it was cancelled", () => {
	const box = anAskBox();
	box.presses("Escape");
	expect(box.cancel).toHaveBeenCalledOnce();
});

it("says what to type", () => {
	expect(anAskBox().label()).toContain("Your reply");
});
