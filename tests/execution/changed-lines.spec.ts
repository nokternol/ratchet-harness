import { expect, it } from "vitest";
import { changedLines } from "../../src/execution/changed-lines.ts";

const from = (before: string | undefined, after: string) =>
	changedLines([{ path: "src/a.ts", before, after }]);

it.each([
	["a new file", undefined, "1\n2\n3\n", "src/a.ts:1-3"],
	["one changed line", "1\n2\n3\n", "1\nX\n3\n", "src/a.ts:2-2"],
	[
		"one line above several the same",
		"1\n2\n3\n4\n",
		"X\n2\n3\n4\n",
		"src/a.ts:1-1",
	],
	["added lines", "1\n2\n", "1\nX\nY\n2\n", "src/a.ts:2-3"],
	["a repeated line added", "1\n1\n", "1\n1\n1\n", "src/a.ts:3-3"],
	["a file with no last line break", "1\n2", "1\nX", "src/a.ts:2-2"],
])("covers %s", (_, before, after, range) => {
	expect(from(before, after)).toEqual([range]);
});

it.each([
	["a file changed back", "1\n2\n", "1\n2\n"],
	["lines only taken away", "1\n2\n3\n", "1\n3\n"],
	["an empty new file", undefined, ""],
])("has none for %s", (_, before, after) => {
	expect(from(before, after)).toEqual([]);
});

it.each([
	["lines far apart", "1\n2\n3\n4\n", "X\n2\n3\nY\n", ["1-1", "4-4"]],
	[
		"a line added and one taken away",
		"1\n2\n3\n4\n",
		"0\n1\n2\n4\nX\n",
		["1-1", "5-5"],
	],
	[
		"repeated lines between changes",
		"}\n\n}\n\n}\n",
		"}\nA\n}\n\n}\nB\n",
		["2-2", "6-6"],
	],
])("leaves out what did not change between %s", (_, before, after, ranges) => {
	expect(from(before, after)).toEqual(ranges.map((one) => `src/a.ts:${one}`));
});

it("covers each file", () => {
	expect(
		changedLines([
			{ path: "src/a.ts", before: undefined, after: "1\n" },
			{ path: "src/b.ts", before: "1\n", after: "2\n" },
		]),
	).toEqual(["src/a.ts:1-1", "src/b.ts:1-1"]);
});
