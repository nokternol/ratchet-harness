import { expect, it } from "vitest";
import { readMutants } from "../../src/packs/typescript/read-mutants.ts";
import { aMutant } from "../support/a-gate.ts";

const failure = {
	stage: "mutation",
	file: "src/a.ts",
	line: 4,
	code: "EqualityOperator",
};

it.each([
	{
		status: "Survived",
		failures: [
			{ ...failure, message: "No test fails when this becomes: a <= b" },
		],
	},
	{
		status: "NoCoverage",
		failures: [{ ...failure, message: "No test runs this line." }],
	},
	{ status: "Killed", failures: [] },
	{ status: "Timeout", failures: [] },
	{ status: "CompileError", failures: [] },
	{ status: "Ignored", failures: [] },
])("reads a mutant that ended as $status", ({ status, failures }) => {
	const mutants = [aMutant({ status })];
	expect(readMutants({ files: { "src/a.ts": { mutants } } })).toEqual(failures);
});

it("says when a mutant takes the code away", () => {
	const mutants = [aMutant({ status: "Survived", replacement: undefined })];
	expect(readMutants({ files: { "src/a.ts": { mutants } } })).toEqual([
		{ ...failure, message: "No test fails when this becomes: nothing" },
	]);
});
