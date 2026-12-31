import { expect, it } from "vitest";
import type { ListedFile } from "../../src/core/index.ts";
import { listProblems } from "../../src/test-writer/list-problems.ts";
import type { TestList } from "../../src/test-writer/test-writer-types.ts";
import { aSlice } from "../support/a-plan.ts";

const aFile = (judges: readonly string[]): ListedFile => ({
	judges,
	tests: [],
});

const aList = ({
	files = {},
	contracts = {},
}: {
	readonly files?: Record<string, ListedFile>;
	readonly contracts?: Record<string, string>;
} = {}): TestList => ({
	contracts: new Map(Object.entries(contracts)),
	language: "typescript",
	files: new Map(Object.entries(files)),
});

const historyList = () =>
	aList({ files: { "tests/history.spec.ts": aFile(["src/history.ts"]) } });

const noFiles = () => false;

it("accepts a list whose files each have a slice", () => {
	expect(
		listProblems(historyList(), [aSlice({ id: "history" })], noFiles),
	).toEqual([]);
});

it("names a test file no slice has", () => {
	const problems = listProblems(
		historyList(),
		[aSlice({ id: "history", oracles: ["tests/other.spec.ts"] })],
		(path: string) => path === "tests/other.spec.ts",
	);
	expect(problems).toEqual([expect.stringContaining("tests/history.spec.ts")]);
});

it("names a test file two slices share", () => {
	const problems = listProblems(
		historyList(),
		[
			aSlice({
				id: "accounts",
				oracles: ["tests/history.spec.ts"],
				writes: ["src/history.ts"],
			}),
			aSlice({
				id: "rates",
				oracles: ["tests/history.spec.ts"],
				writes: ["src/history.ts"],
			}),
		],
		noFiles,
	);
	expect(problems).toEqual([expect.stringMatching(/accounts[\s\S]*rates/)]);
});

it("names a test file that is neither listed nor there", () => {
	const problems = listProblems(
		historyList(),
		[
			aSlice({
				id: "history",
				oracles: ["tests/history.spec.ts", "tests/ghost.spec.ts"],
			}),
		],
		noFiles,
	);
	expect(problems).toEqual([expect.stringContaining("tests/ghost.spec.ts")]);
});

it("names a slice that may not write what its tests judge", () => {
	const problems = listProblems(
		aList({
			files: {
				"tests/history.spec.ts": aFile(["src/history.ts"]),
				"tests/rates.spec.ts": aFile(["src/rates.ts"]),
			},
		}),
		[
			aSlice({ id: "history", oracles: ["tests/rates.spec.ts"] }),
			aSlice({ id: "rates", oracles: ["tests/history.spec.ts"] }),
		],
		noFiles,
	);
	expect(problems).toEqual([
		expect.stringContaining("history"),
		expect.stringContaining("rates"),
	]);
});

it("names a contract nothing judges", () => {
	const problems = listProblems(
		aList({
			files: { "tests/history.spec.ts": aFile(["src/history.ts"]) },
			contracts: { "src/lost.ts": "export declare const lost: () => void;" },
		}),
		[aSlice({ id: "history" })],
		noFiles,
	);
	expect(problems).toEqual([expect.stringContaining("src/lost.ts")]);
});

it("accepts a slice that may write the judged file by a pattern", () => {
	const slice = aSlice({ id: "history", writes: ["src/*.ts"] });
	expect(listProblems(historyList(), [slice], noFiles)).toEqual([]);
});
