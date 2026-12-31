// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { aDecision, aPage, type Page } from "../support/a-page.ts";

const tree = {
	type: "SET_TREE" as const,
	rootName: "shop",
	files: ["src/a.ts"],
};

const file = (content = "one") =>
	({ type: "OPEN_FILE", path: "src/a.ts", content }) as const;

const markedFile = {
	...file("one\ntwo\nthree"),
	highlight: { fromLine: 2, toLine: 3 },
};

/** A page with a decision that has been in view for a second. */
const ready = (page: Page = aPage()) => {
	page.hears(aDecision());
	page.waits(1000);
	return page;
};

/** A ready page with a marked file in view. */
const reading = () => {
	const page = aPage();
	page.hears(markedFile);
	return ready(page);
};

it("asks for a file that is chosen", () => {
	const page = aPage();
	page.hears({ ...tree, files: ["a.ts"] });
	page.clicks("a.ts");
	expect(page.sent).toEqual([{ type: "REQUEST_FILE", path: "a.ts" }]);
});

it("keeps the files when the decision comes", () => {
	const page = aPage();
	page.hears(tree);
	page.hears(file("let kept = 7;"));
	page.hears(aDecision());
	expect(page.text()).toContain("let kept = 7;");
});

it("keeps the decision when a file comes", () => {
	const page = ready();
	page.hears(file());
	expect(page.text()).toContain("Where sessions live");
});

it("shows a change it is sent", () => {
	const page = aPage();
	page.hears({
		type: "SHOW_DIFF",
		path: "src/a.ts",
		before: "one",
		after: "2",
	});
	expect(page.text()).toMatch(/one.*2/s);
});

it("closes a tab it is told to", () => {
	const page = aPage();
	page.hears(file());
	page.hears({ type: "CLOSE_TAB", path: "src/a.ts" });
	expect(page.text()).not.toContain("one");
});

it.each([
	["the key o", (page: Page) => page.presses("o")],
	["the button", (page: Page) => page.clicks("Open editor")],
])("opens the file in view in the editor with %s", (_, open) => {
	const page = reading();
	open(page);
	expect(page.sent).toEqual([
		{ type: "OPEN_IN_EDITOR", path: "src/a.ts", line: 2 },
	]);
});

it("opens nothing when no file is in view", () => {
	const page = ready();
	page.presses("o");
	expect(page.sent).toEqual([]);
});

it("still waits for an answer after opening the editor", () => {
	const page = reading();
	page.presses("o");
	page.waits(1000);
	page.clicks("Agree");
	expect(page.sent.at(-1)).toEqual({
		type: "DECIDE",
		id: 7,
		action: "approve",
	});
});

it("takes o as a letter in a question", () => {
	const page = reading();
	page.presses("r");
	page.waits(5000);
	page.presses("o");
	expect(page.sent).toEqual([]);
});

it("keeps the files in view while a question is typed", () => {
	const page = aPage();
	page.hears(file("let kept = 7;"));
	ready(page).presses("r");
	expect(page.text()).toContain("let kept = 7;");
});

it("says why a file cannot be shown", () => {
	const page = aPage();
	page.hears({ ...file(""), problem: "It may hold secrets", asked: true });
	expect(page.text()).toContain("cannot be shown here. It may hold secrets");
});

it.each([
	[
		"src/a.ts:4-6",
		{ type: "REQUEST_FILE", path: "src/a.ts", line: 4, toLine: 6 },
	],
	["src/a.ts", { type: "REQUEST_FILE", path: "src/a.ts" }],
	["total()", { type: "FIND_NAME", name: "total" }],
])("follows %s from the words of a decision", (code, sent) => {
	const page = aPage();
	page.hears(tree);
	page.hears(aDecision({ text: `See \`${code}\` first` }));
	page.clicks(code);
	expect(page.sent).toEqual([sent]);
});

it("goes to a place in the code behind a decision", () => {
	const page = aPage();
	page.hears(
		aDecision({ shows: [{ path: "src/a.ts", fromLine: 2, toLine: 3 }] }),
	);
	page.clicks("src/a.ts lines 2 to 3");
	expect(page.sent).toEqual([
		{ type: "REQUEST_FILE", path: "src/a.ts", line: 2, toLine: 3 },
	]);
});
