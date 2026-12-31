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
	["no key at all", () => {}],
])("takes a reply started with %s", (_, start) => {
	const page = ready();
	start(page);
	page.types("Why now?");
	page.clicks("Send reply");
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

it("is still waiting after they leave the box", () => {
	const page = asking();
	page.presses("Escape");
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([approval]);
});

it("takes no agreement while a reply is typed and not sent", () => {
	const page = asking();
	page.types("Why now?");
	page.presses("Escape");
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([]);
	expect(page.text()).toContain("Send or clear your reply");
});

it("takes no agreement until the end of the question was in view", () => {
	const page = aPage();
	page.showsQuestionEnd(false);
	page.hears(aDecision());
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([]);
	expect(page.text()).toContain("Read to the end of the question");
	page.showsQuestionEnd(true);
	page.clicks("Agree");
	expect(page.sent).toEqual([approval]);
});

it("can agree again once the reply is cleared", () => {
	const page = asking();
	page.types("Why now?");
	page.types("");
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([approval]);
});

/** A page where they typed about one decision, and another took its place. */
const interrupted = () => {
	const page = asking();
	page.types("Why now?");
	page.hears(aDecision({ id: 8, title: "Which queue" }));
	page.waits(1000);
	return page;
};

it("never puts unsent words in the box of another decision", () => {
	const page = interrupted();
	expect([page.typed(), page.isReplying()]).toEqual(["", false]);
	expect(page.text()).toContain("about “Where sessions live”: Why now?");
	page.presses("r");
	page.presses("Enter");
	expect(page.sent).toEqual([]);
});

it("uses unsent words for the new decision when they ask for that", () => {
	const page = interrupted();
	page.clicks("Use these words here");
	page.presses("Enter");
	expect(page.sent).toEqual([
		{ type: "DECIDE", id: 8, action: "reply", text: "Why now?" },
	]);
	expect(page.text()).not.toContain("Not sent, about");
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
	expect(page.text()).toContain("tell your agent to carry on");
});
