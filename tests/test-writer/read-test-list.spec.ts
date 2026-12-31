import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readTestList } from "../../src/test-writer/read-test-list.ts";
import type { TestList } from "../../src/test-writer/test-writer-types.ts";

type ReadResult =
	| { readonly ok: true; readonly value: TestList }
	| { readonly ok: false; readonly problems: readonly string[] };

const plan = readFileSync(
	new URL("../fixtures/time-totals.md", import.meta.url),
	"utf8",
);

const readList = (text = plan): TestList => {
	const result: ReadResult = readTestList(text);
	if (!result.ok) {
		throw new Error(result.problems.join("\n"));
	}
	return result.value;
};

it("reads each test under its file", () => {
	const names = readList()
		.files.get("tests/history.spec.ts")
		?.tests.map(({ name }) => name);
	expect(names).toEqual([
		"adds lengths of time",
		"leaves a damaged history as it was",
	]);
});

it("takes the assertion out of its entry", () => {
	const first = readList().files.get("tests/history.spec.ts")?.tests[0]
		?.assertion;
	expect(first).toBe('expect(total(["1h30m", "30m"])).toBe(120)');
});

it("knows which tests pass already", () => {
	const passesAlready = readList()
		.files.get("tests/history.spec.ts")
		?.tests.map((test) => test.passesAlready);
	expect(passesAlready).toEqual([false, true]);
});

it("reads the contract without its code fence", () => {
	expect(readList().contracts.get("src/history.ts")).toBe(
		[
			'/** Adds up lengths of time, such as "1h30m". */',
			"export declare const total: (times: readonly string[]) => number;",
			"/** Adds a total to the history file. */",
			"export declare const saveTotal: (file: string, minutes: number) => void;",
		].join("\n"),
	);
});

it("does not take a heading in a code fence for a test", () => {
	const withFence = plan.replace(
		"- Catches: hours read as minutes.",
		"- Catches: hours read as minutes.\n\n```md\n#### not a test\n```",
	);
	expect(
		readList(withFence).files.get("tests/history.spec.ts")?.tests,
	).toHaveLength(2);
});

it("takes a plan with no tests as an empty list", () => {
	const result: ReadResult = readTestList("# Plan\n\nParse.");
	expect(result.ok && result.value.files.size).toBe(0);
});

it("names every fault at once", () => {
	const bad = [
		"## Contract",
		"",
		"### src/empty.ts",
		"",
		"## Tests",
		"",
		"### tests/a.spec.ts",
		"",
		"Judges: src/empty.ts",
		"",
		"#### dup test",
		"- Then: `expect(1).toBe(1)`",
		"",
		"#### dup test",
		"- Then: `expect(1).toBe(1)`",
		"",
		"#### missing then",
		"- Protects: nothing",
		"",
		"### tests/empty.spec.ts",
		"",
		"Judges: src/empty.ts",
		"",
		"### tests/no-judges.spec.ts",
		"",
		"#### some test",
		"- Then: `expect(1).toBe(1)`",
		"",
		"### ../a.spec.ts",
		"",
		"Judges: src/empty.ts",
		"",
		"#### outside test",
		"- Then: `expect(1).toBe(1)`",
	].join("\n");
	const result: ReadResult = readTestList(bad);
	const targets = [
		"src/empty.ts",
		"dup test",
		"missing then",
		"tests/empty.spec.ts",
		"tests/no-judges.spec.ts",
		"../a.spec.ts",
	];
	expect(
		!result.ok &&
			result.problems.length === 6 &&
			targets.every((target) =>
				result.problems.some((problem) => problem.includes(target)),
			),
	).toBe(true);
});

const problemsAfter = (from: string, to: string): readonly string[] => {
	expect.assert(plan.includes(from));
	const result: ReadResult = readTestList(plan.replace(from, to));
	return result.ok ? [] : result.problems;
};

it.each([
	[
		"words that are no path",
		"Judges: src/history.ts",
		"Judges: Totals by hand",
	],
	["a contract outside the repo", "### src/history.ts", "### ../history.ts"],
	[
		"a contract among git's own files",
		"### src/history.ts",
		"### .git/hooks/x",
	],
	[
		"a test file that is listed twice",
		"## Tests\n",
		"## Tests\n\n### tests/history.spec.ts\n\nJudges: src/history.ts\n",
	],
])("refuses %s", (_, from, to) => {
	expect(problemsAfter(from, to)).not.toEqual([]);
});

it("reads paths in code marks", () => {
	const text = plan.replace(
		"Judges: src/history.ts",
		"Judges: `src/history.ts`",
	);
	expect(readList(text).files.get("tests/history.spec.ts")?.judges).toEqual([
		"src/history.ts",
	]);
});

it("does not take a no for a test that passes already", () => {
	const text = plan.replace(/Passes already: .*/, "Passes already: no");
	const tests = readList(text).files.get("tests/history.spec.ts")?.tests;
	expect(tests?.[1]?.passesAlready).toBe(false);
});
