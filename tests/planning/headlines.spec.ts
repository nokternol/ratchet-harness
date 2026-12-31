import { expect, it } from "vitest";
import {
	changesBetween,
	leftOutOf,
	sourceOf,
} from "../../src/planning/headlines.ts";

const SAID = "Hold prices in both, so a total can never mix the two.\nYes";
const because = (reason: string) => ({ entry: `- Because: ${reason}` });
const sourceFor = (reason: string) =>
	sourceOf(because(reason), SAID, (path) => path === "docs/a.md");

it.each([
	['"a total can never mix the two"', "said"],
	["“A total can never  mix the two.”", "said"],
	['"a total may mix the two"', "guess"],
	['"yes"', "guess"],
	["docs/a.md", "found"],
	["`docs/a.md:4-9`", "found"],
	["docs/gone.md", "guess"],
	["guess", "guess"],
	["they asked for it", "guess"],
	["", "guess"],
])("counts the reason %s as %s", (reason, source) => {
	expect(sourceFor(reason)).toBe(source);
});

it("counts a behaviour with no reason as a guess", () => {
	expect(sourceOf({ entry: "- Then: `a`" }, SAID, () => true)).toBe("guess");
});

const aTest = (name: string, entry = "- Then: `a`") => ({
	...{ name, entry, assertion: "a", passesAlready: false },
});
const between = (
	[before, ...was]: [string, ...ReturnType<typeof aTest>[]],
	[now, ...is]: [string, ...ReturnType<typeof aTest>[]],
) =>
	changesBetween(
		{ plan: before, tests: was },
		{ plan: now, tests: is },
		() => "guess",
	);
const NOTHING = {
	...{ gone: [], added: [], altered: [], leftOut: [], takenUp: [] },
	otherLines: 0,
};

it("shows a lost behaviour as gone, although the plan gives a reason", () => {
	const left = '## Left out\n- holds a refund\n  - Because: "a total"';
	expect(between(["", aTest("holds a refund")], [left])).toEqual({
		...NOTHING,
		gone: ["holds a refund"],
	});
});

it("tells of other details under the same heading, but not of another reason or spacing", () => {
	const was = aTest("a", "- Because: guess\n- Protects: b\n- Then: `1`");
	const same = aTest("a", '- Because: "x"\n- Protects:  b\n\n- Then: `1`');
	const other = aTest("a", "- Protects: b\n- Then: `2`");
	expect(between(["", was], ["", same])).toEqual(NOTHING);
	expect(between(["", was], ["", other]).altered).toEqual(["a"]);
});

it("tells what is now left out, and what no longer is", () => {
	const { leftOut, takenUp } = between(
		["## Left out\n- Tax"],
		["## Left out\n- Refunds"],
	);
	expect([leftOut, takenUp]).toEqual([["Refunds"], ["Tax"]]);
});

it("counts the lines that no headline stands for", () => {
	const before = "# Plan\nUse a file\nKeep it\n## Tests\n#### a";
	const now = "# Plan\nUse a table\nKeep it\n## Tests\n#### b";
	expect(between([before], [now]).otherLines).toBe(1);
});

it("lists what is left out, and nothing from other sections", () => {
	const plan =
		"# Plan\n- step\n## Left out\n- Tax\n  - Because: guess\n## Contract\n- x";
	expect(leftOutOf(plan)).toEqual(["Tax"]);
});
