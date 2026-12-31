import { expect, it } from "vitest";
import { aDecision, aPage, type Page } from "../support/a-page.ts";

const approval = { type: "DECIDE", id: 7, action: "approve" };

/** A page whose decision has been in view for a second. */
const ready = () => {
	const page = aPage();
	page.hears(aDecision());
	page.waits(1000);
	return page;
};

/** A ready page with the question box open. */
const asking = () => {
	const page = ready();
	page.presses("r");
	return page;
};

it.each([
	["the key r", (page: Page) => page.presses("r")],
	["the button", (page: Page) => page.clicks("Reply")],
])("asks a question opened with %s", (_, open) => {
	const page = ready();
	open(page);
	page.types("Why now?");
	page.presses("Enter");
	expect(page.sent).toEqual([
		{ type: "DECIDE", id: 7, action: "reply", text: "Why now?" },
	]);
});

it("sends nothing just for opening the box", () => {
	expect(asking().sent).toEqual([]);
});

it("keeps the r out of the reply", () => {
	expect(ready().presses("r")).toBe(false);
});

it.each(["a", "r", "o"])("takes %s as a letter in a question", (key) => {
	const page = asking();
	page.waits(5000);
	page.presses(key);
	expect(page.sent).toEqual([]);
});

it.each(["a", "r"])("lets %s be typed in a question", (key) => {
	const page = asking();
	page.waits(5000);
	expect(page.presses(key)).toBe(true);
});

it("is still waiting after a cancel", () => {
	const page = asking();
	page.presses("Escape");
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([approval]);
});

it("waits a second after a cancel", () => {
	const page = asking();
	page.waits(5000);
	page.presses("Escape");
	page.waits(999);
	page.clicks("Agree");
	expect(page.sent).toEqual([]);
});

it("opens one box only", () => {
	const page = asking();
	page.waits(1000);
	page.clicks("Reply");
	expect(page.boxes()).toBe(1);
});

it("takes no answer from the buttons while asking", () => {
	const page = asking();
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([]);
});

it("offers nothing more once a reply has gone", () => {
	const page = asking();
	page.types("Why now?");
	page.presses("Enter");
	expect(() => page.clicks("Agree")).toThrow("no button");
});

it("keeps an unsent question in view when the harness goes", () => {
	const page = asking();
	page.types("Why now?");
	page.loses();
	expect(`${page.text()}${page.typed()}`).toContain("Why now?");
});

it("says that nothing was approved when the harness goes", () => {
	const page = asking();
	page.types("Why now?");
	page.loses();
	expect(page.text()).toContain("Nothing was approved");
});

it("still has the unsent question after a late Enter", () => {
	const page = asking();
	page.types("Why now?");
	page.loses();
	page.presses("Enter");
	expect(`${page.text()}${page.typed()}`).toContain("Why now?");
});

it("says what to do if the agent has stopped listening", () => {
	const page = asking();
	page.types("Why now?");
	page.presses("Enter");
	expect(page.text()).toContain("tell it to carry on");
});
