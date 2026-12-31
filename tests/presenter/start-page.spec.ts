import { expect, it } from "vitest";
import { aDecision, aPage } from "../support/a-page.ts";

const approval = { type: "DECIDE", id: 7, action: "approve" };

/** A page that has just been sent its decision. */
const deciding = () => {
	const page = aPage();
	page.hears(aDecision());
	return page;
};

it.each(["a", "A", "Enter", "y"])("never approves with the key %s", (key) => {
	const page = deciding();
	page.waits(1000);
	page.presses(key);
	expect(page.sent).toEqual([]);
});

it("approves with the button", () => {
	const page = deciding();
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent).toEqual([approval]);
});

it("ignores a key pressed as the window opens", () => {
	const page = deciding();
	page.waits(999);
	page.presses("r");
	expect(page.isReplying()).toBe(false);
});

it("ignores the button as the window opens", () => {
	const page = deciding();
	page.waits(999);
	page.clicks("Agree");
	expect(page.sent).toEqual([]);
});

it("times the wait from when the decision is shown", () => {
	const page = aPage();
	page.waits(5000);
	page.hears(aDecision());
	page.waits(999);
	page.clicks("Agree");
	expect(page.sent).toEqual([]);
});

it("ignores a held key", () => {
	const page = deciding();
	page.waits(1000);
	page.presses("r", { repeat: true });
	expect(page.isReplying()).toBe(false);
});

it.each(["ctrlKey", "altKey", "metaKey"])(
	"ignores a shortcut with %s",
	(modifier) => {
		const page = deciding();
		page.waits(1000);
		page.presses("r", { [modifier]: true });
		expect(page.isReplying()).toBe(false);
	},
);

it("ignores other keys", () => {
	const page = deciding();
	page.waits(1000);
	page.presses("b");
	expect(page.sent).toEqual([]);
});

it("offers nothing to agree to before there is a decision", () => {
	expect(() => aPage().clicks("Agree")).toThrow("no button");
});

it("answers once", () => {
	const page = deciding();
	page.waits(1000);
	page.clicks("Agree");
	expect(() => page.clicks("Agree")).toThrow("no button");
});

it("shuts when the harness says so", () => {
	const page = aPage();
	page.hears({ type: "SHUTDOWN" });
	expect(page.isShut()).toBe(true);
});

it("stays when they have typed words and not sent them", () => {
	const page = deciding();
	page.types("Why now?");
	page.hears({ type: "WITHDRAW", text: "You answered in the chat." });
	page.hears({ type: "SHUTDOWN" });
	expect(page.isShut()).toBe(false);
	expect(page.text()).toContain("You had not sent: Why now?");
});

it("shuts once their reply is sent", () => {
	const page = deciding();
	page.types("Why now?");
	page.clicks("Send reply");
	page.hears({ type: "SHUTDOWN" });
	expect(page.isShut()).toBe(true);
});

it("says when the harness has gone", () => {
	const page = deciding();
	page.loses();
	expect(page.text()).toContain("Nothing was approved");
});

it("offers nothing to agree to once the harness has gone", () => {
	const page = deciding();
	page.loses();
	expect(() => page.clicks("Agree")).toThrow("no button");
});

it("does not cry wolf after an answer", () => {
	const page = deciding();
	page.waits(1000);
	page.clicks("Agree");
	page.loses();
	expect(page.text()).not.toContain("Nothing was approved");
});

it("opens no reply for an r typed among other letters", () => {
	const page = deciding();
	page.waits(1000);
	page.presses("b");
	page.waits(999);
	page.presses("r");
	expect(page.isReplying()).toBe(false);
});

it("lets the button be pressed from the keyboard", () => {
	const page = deciding();
	page.waits(1000);
	page.presses("Enter");
	page.clicks("Agree");
	expect(page.sent).toEqual([approval]);
});

it("stays open while a decision waits", () => {
	expect(deciding().isShut()).toBe(false);
});
