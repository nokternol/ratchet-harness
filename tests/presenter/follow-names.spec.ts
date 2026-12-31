// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { nameAt } from "../../packages/presenter/src/name-at.ts";
import { aDecision, aPage, type Page } from "../support/a-page.ts";

const place = (path: string, line: number, declares = false) => ({
	path,
	line,
	text: `${path} text`,
	declares,
});

const box = (): HTMLInputElement => {
	const found = document.querySelector("input");
	if (!found) throw new Error("There is no box to find a name");
	return found;
};

const looksFor = (page: Page, name: string) => {
	box().focus();
	box().value = name;
	page.presses("Enter");
};

const file = (path: string, content: string, asked?: true) =>
	({ type: "OPEN_FILE", path, content, ...(asked && { asked }) }) as const;

it.each([
	["a.total(b)", 2, "total"],
	["a.total(b)", 7, "total"],
	["x + 12", 5, undefined],
	["  ", 1, undefined],
	["größe = 1", 3, "größe"],
])("names what is under a click in %j at %i", (line, column, name) => {
	expect(nameAt(line, column)).toBe(name);
});

it("finds a name, and opens a place at its line", () => {
	const page = aPage();
	looksFor(page, "total");
	page.hears({
		type: "SHOW_NAME",
		name: "total",
		places: [place("src/b.ts", 4, true), place("src/c.ts", 9)],
		more: 3,
	});
	expect(page.text()).toMatch(
		/Looks declared here.*src\/b\.ts:4.*Used here.*src\/c\.ts:9.*and 3 more places/,
	);
	page.clicks("src/c.ts:9src/c.ts text");
	expect(page.sent).toEqual([
		{ type: "FIND_NAME", name: "total" },
		{ type: "REQUEST_FILE", path: "src/c.ts", line: 9 },
	]);
});

it("says when a name is nowhere, and why a search did not work", () => {
	const page = aPage();
	looksFor(page, "gone");
	const none = {
		type: "SHOW_NAME" as const,
		name: "gone",
		places: [],
		more: 0,
	};
	page.hears(none);
	expect(page.text()).toContain("Nothing in the project holds gone");
	page.hears({ ...none, problem: "git could not search" });
	expect(page.text()).toContain("git could not search");
});

it("leaves out a late answer to an earlier search", () => {
	const page = aPage();
	looksFor(page, "first");
	looksFor(page, "second");
	page.hears({
		type: "SHOW_NAME",
		name: "first",
		places: [place("src/old.ts", 1)],
		more: 0,
	});
	expect(page.text()).not.toContain("src/old.ts");
});

it("takes no letter typed in the box as a command", () => {
	const page = aPage();
	page.hears(file("src/a.ts", "one"));
	page.hears(aDecision());
	page.waits(2000);
	box().focus();
	expect(page.presses("r")).toBe(true);
	page.waits(2000);
	page.presses("o");
	expect(page.isAsking()).toBe(false);
	expect(page.sent).toEqual([]);
});

it("goes back to the change they left, even in the same file", () => {
	const page = aPage();
	page.hears({
		type: "SHOW_DIFF",
		path: "src/a.ts",
		before: "was here",
		after: "is here",
	});
	page.hears(file("src/a.ts", "whole file", true));
	expect(page.text()).not.toContain("was here");
	page.clicks("Back");
	expect(page.text()).toContain("was here");
});

it("has nothing to go back to when the agent opened the files", () => {
	aPage().hears(file("src/a.ts", "one"));
	const back = [...document.querySelectorAll("button")].find(
		(one) => one.textContent === "Back",
	);
	expect(back?.hidden).toBe(true);
});

it("takes the buttons away when they answered in the chat, and keeps what they were typing", () => {
	const page = aPage();
	page.hears(aDecision());
	page.waits(2000);
	page.clicks("Reply");
	page.types("But what about");
	page.hears({ type: "WITHDRAW", text: "You answered in the chat." });
	expect(page.text()).toContain("You answered in the chat.");
	expect(page.text()).toContain("But what about");
	expect(() => page.clicks("Agree")).toThrow("no button");
});
