import { expect, it } from "vitest";
import { readLintReport } from "../../src/packs/typescript/read-lint-report.ts";
import type { LintReport } from "../../src/packs/typescript/reports.ts";

type Diagnostic = LintReport["diagnostics"][number];
const aDiagnostic = (telling: Partial<Diagnostic> = {}): Diagnostic => ({
	severity: "error",
	category: "lint/style/useConst",
	message: "This let is assigned once.",
	location: { path: "src/login.ts", start: { line: 3 } },
	advices: [],
	...telling,
});
const failure = {
	stage: "lint",
	file: "src/login.ts",
	line: 3,
	code: "lint/style/useConst",
	message: "This let is assigned once.",
};
const warning = aDiagnostic({
	severity: "warning",
	message: "Only a warning.",
});

it.each([
	{ given: "an error", diagnostics: [aDiagnostic()], failures: [failure] },
	{
		given: "an error with advice",
		diagnostics: [
			aDiagnostic({ advices: [{ text: "Safe fix: Use const." }, {}] }),
		],
		failures: [{ ...failure, hint: "Safe fix: Use const." }],
	},
	{
		given: "an error with a warning",
		diagnostics: [warning, aDiagnostic()],
		failures: [failure],
	},
	{
		given: "a warning alone",
		diagnostics: [warning],
		failures: [{ ...failure, message: "Only a warning." }],
	},
	{
		given: "an error about a whole file",
		diagnostics: [
			aDiagnostic({ location: { path: "src/a.ts", start: { line: 0 } } }),
		],
		failures: [
			{
				stage: "lint",
				file: "src/a.ts",
				code: failure.code,
				message: failure.message,
			},
		],
	},
])("reads $given", ({ diagnostics, failures }) => {
	expect(readLintReport({ diagnostics })).toEqual(failures);
});
