import { expect, it } from "vitest";
import { readTestReport } from "../../src/packs/typescript/read-test-report.ts";
import { aTestFile } from "../support/a-gate.ts";

it("gives an error that escaped every test as a failure", () => {
	const unhandled = [
		{
			path: "src/login.ts",
			name: "TypeError",
			message: "Cannot read /repo/src/login.ts",
			line: 3,
		},
	];
	expect(readTestReport({ files: [aTestFile()], unhandled }, "/repo")).toEqual([
		{
			stage: "test",
			file: "src/login.ts",
			line: 3,
			code: "TypeError",
			message: "Cannot read src/login.ts",
		},
	]);
});

it("gives an error that escaped every test its comparison", () => {
	const unhandled = [
		{ path: "src/a.ts", name: "Error", message: "not equal", diff: "- 2\n+ 1" },
	];
	expect(readTestReport({ files: [], unhandled }, "/repo")).toMatchObject([
		{ message: "not equal\n- 2\n+ 1" },
	]);
});

it("gives it once, however many files ran", () => {
	const unhandled = [{ path: "src/a.ts", name: "Error", message: "lost" }];
	const files = [aTestFile(), aTestFile({ path: "tests/logout.spec.ts" })];
	expect(readTestReport({ files, unhandled }, "/repo")).toHaveLength(1);
});
