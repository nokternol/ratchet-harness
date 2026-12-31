import { expect, it } from "vitest";
import { readTestReport } from "../../src/packs/typescript/read-test-report.ts";
import { aTestFile } from "../support/a-gate.ts";

const error = {
	name: "AssertionError",
	message: "expected 1 to be 2",
	line: 7,
};

it("gives a failed test its name, message, comparison and line", () => {
	const tests = [
		{
			name: "adds",
			state: "failed" as const,
			errors: [{ ...error, diff: "- 2\n+ 1" }],
		},
	];
	expect(readTestReport({ files: [aTestFile({ tests })] }, "/repo")).toEqual([
		{
			stage: "test",
			file: "tests/login.spec.ts",
			line: 7,
			code: "AssertionError",
			message: "adds: expected 1 to be 2\n- 2\n+ 1",
		},
	]);
});

it("gives a file that could not load as a failure, with paths from the repo", () => {
	const errors = [
		{ name: "Error", message: "Cannot find '../a.js' from /repo/tests/a.ts" },
	];
	expect(
		readTestReport({ files: [aTestFile({ errors, tests: [] })] }, "/repo"),
	).toEqual([
		{
			stage: "test",
			file: "tests/login.spec.ts",
			code: "Error",
			message: "Cannot find '../a.js' from tests/a.ts",
		},
	]);
});

it("finds nothing in tests that passed or were skipped", () => {
	const tests = (["passed", "skipped"] as const).map((state) => ({
		name: state,
		state,
		errors: [],
	}));
	expect(readTestReport({ files: [aTestFile({ tests })] }, "/repo")).toEqual(
		[],
	);
});

it("gives a file's own error its line and comparison", () => {
	const errors = [{ ...error, diff: "- 2\n+ 1" }];
	expect(
		readTestReport({ files: [aTestFile({ errors, tests: [] })] }, "/repo"),
	).toMatchObject([{ line: 7, message: "expected 1 to be 2\n- 2\n+ 1" }]);
});

it("gives paths from the repo in a failed test's message", () => {
	const errors = [{ name: "Error", message: "no file /repo/src/a.ts" }];
	const tests = [{ name: "reads", state: "failed" as const, errors }];
	expect(
		readTestReport({ files: [aTestFile({ tests })] }, "/repo"),
	).toMatchObject([{ message: "reads: no file src/a.ts" }]);
});
