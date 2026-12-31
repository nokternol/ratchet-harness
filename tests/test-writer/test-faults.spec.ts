import { expect, it } from "vitest";
import type { ListedTest, TestRun } from "../../src/core/index.ts";
import { typescriptTestText } from "../../src/packs/typescript/test-text.ts";
import { runFaults } from "../../src/test-writer/test-faults.ts";

const textFaults = (tests: readonly ListedTest[], text: string) =>
	typescriptTestText.faults({ judges: [], tests }, text);

const goodText = `import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { saveTotal, total } from "../../src/history.ts";

const aFile = (text?: string): string => text ?? "history.txt";

it("adds lengths of time", () => {
	expect(total(["1h30m", "30m"])).toBe(120);
});`;

const secondText = `it("leaves a damaged history as it was", () => {
	const file = aFile("not a history");
	try {
		saveTotal(file, 90);
	} catch {}
	expect(readFileSync(file, "utf8")).toBe("not a history");
});`;

const firstTest: ListedTest = {
	name: "adds lengths of time",
	entry: `#### adds lengths of time

- Protects: the owner can trust a total.
- Given: nothing else
- Then: \`expect(total(["1h30m", "30m"])).toBe(120)\`
- Catches: hours read as minutes.`,
	assertion: `expect(total(["1h30m", "30m"])).toBe(120)`,
	passesAlready: false,
};

const secondTest: ListedTest = {
	name: "leaves a damaged history as it was",
	entry: `#### leaves a damaged history as it was

- Protects: a history that could be mended is never wiped.
- Given: \`file\` holds \`"not a history"\`, then \`saveTotal\` of \`90\`, whose error is ignored
- Then: \`expect(readFileSync(file, "utf8")).toBe("not a history")\`
- Catches: starting again over a damaged file.
- Passes already: nothing has touched the file.`,
	assertion: `expect(readFileSync(file, "utf8")).toBe("not a history")`,
	passesAlready: true,
};

const run = (name: string, state: TestRun["state"]): TestRun => ({
	name,
	state,
});

it("finds no fault in a faithful text", () => {
	expect(textFaults([firstTest], goodText)).toEqual([]);
});

it("allows an assertion laid out over several lines", () => {
	const text = goodText.replace(
		'expect(total(["1h30m", "30m"])).toBe(120);',
		'expect(\n\t\ttotal(["1h30m", "30m"]),\n\t).toBe(120,);',
	);
	expect(textFaults([firstTest], text)).toEqual([]);
});

it.each([
	["121", 'expect(total(["1h30m", "30m"])).toBe(121);'],
	[".not.toBe(120)", 'expect(total(["1h30m", "30m"])).not.toBe(120);'],
	["toBeTruthy()", 'expect(total(["1h30m", "30m"])).toBeTruthy();'],
])("names an assertion that was changed: %s", (_, assertion) => {
	const text = goodText.replace(
		'expect(total(["1h30m", "30m"])).toBe(120);',
		assertion,
	);
	expect(textFaults([firstTest], text)).toEqual([
		expect.stringContaining("toBe(120)"),
	]);
});

it("names a file with more assertions than entries", () => {
	const text = goodText.replace(
		'\texpect(total(["1h30m", "30m"])).toBe(120);',
		'\texpect(total(["1h30m", "30m"])).toBe(120);\n\texpect(1).toBe(1);',
	);
	expect(textFaults([firstTest], text)).toEqual([expect.stringContaining("2")]);
});

it("names an input that was changed", () => {
	const text = secondText
		.replace('aFile("not a history")', 'aFile("other")')
		.replace("saveTotal(file, 90)", "saveTotal(file, 91)");
	expect(textFaults([secondTest], text)).toEqual([
		expect.stringContaining("90"),
	]);
});

it("finds no fault when every test failed", () => {
	expect(runFaults([firstTest], [run(firstTest.name, "failed")])).toEqual([]);
});

it.each([
	["left out", []],
	["skipped", [run(firstTest.name, "skipped")]],
	["pending", [run(firstTest.name, "pending")]],
])("names a listed test that did not run: %s", (_, runs) => {
	expect(runFaults([firstTest], runs)).toEqual([
		expect.stringContaining(firstTest.name),
	]);
});

it("names a test nobody listed", () => {
	expect(
		runFaults(
			[firstTest],
			[run(firstTest.name, "failed"), run("also works", "failed")],
		),
	).toEqual([expect.stringContaining("also works")]);
});

it("names a test that passes with nothing built", () => {
	expect(runFaults([firstTest], [run(firstTest.name, "passed")])).toEqual([
		expect.stringContaining(firstTest.name),
	]);
});

it("allows a test marked as passing already", () => {
	expect(runFaults([secondTest], [run(secondTest.name, "passed")])).toEqual([]);
});

it("counts the rows of a table as one test", () => {
	const tableTest: ListedTest = {
		name: "reads %s",
		entry: "#### reads %s",
		assertion: "expect(time).toBe(value)",
		passesAlready: false,
	};
	expect(
		runFaults(
			[tableTest],
			[run("reads 1h", "failed"), run("reads 5m", "failed")],
		),
	).toEqual([]);
});

const changed = (from: string, to: string) => {
	expect.assert(goodText.includes(from));
	return textFaults([firstTest], goodText.replace(from, to));
};
const ASSERTION = 'expect(total(["1h30m", "30m"])).toBe(120);';

it("does not count an assertion in a comment", () => {
	const faults = changed(ASSERTION, `// ${ASSERTION}\n\tthrow new Error();`);
	expect(faults).toContainEqual(expect.stringContaining("Missing assertion"));
});

it.each([
	["in single quotes", ASSERTION.replaceAll('"', "'")],
	["after a comment with an apostrophe", `// don't round\n\t${ASSERTION}`],
])("allows an assertion %s", (_, assertion) => {
	expect(changed(ASSERTION, assertion)).toEqual([]);
});

it("names an assertion that stands under another test's name", () => {
	const text = `${goodText.replace(ASSERTION, "")}\n${secondText.replace("try {", `${ASSERTION} try {`)}`;
	expect(textFaults([firstTest, secondTest], text)).toEqual([
		expect.stringContaining(firstTest.name),
	]);
});

it("allows an entry whose assertion expects twice", () => {
	const twice = {
		...firstTest,
		assertion: `${ASSERTION} expect(total([])).toBe(0)`,
	};
	const text = goodText.replace(ASSERTION, `${twice.assertion};`);
	expect(textFaults([twice], text)).toEqual([]);
});

it("names a table that skipped one of its rows", () => {
	const table = { ...firstTest, name: "reads %s" };
	expect(
		runFaults([table], [run("reads 1h", "failed"), run("reads 5m", "skipped")]),
	).toEqual([expect.stringContaining("reads %s")]);
});

it("does not let one run stand for two listed tests", () => {
	const table = { ...firstTest, name: "reads %s" };
	const exact = { ...firstTest, name: "reads 1h" };
	expect(runFaults([table, exact], [run("reads 1h", "failed")])).toEqual([
		expect.stringContaining("reads %s"),
	]);
});
