import type { FailureItem } from "../../core/index.ts";
import type { TestReport } from "./reports.ts";

type TestError = TestReport["files"][number]["errors"][number];

export const readTestReport = (
	report: TestReport,
	repoRoot: string,
): FailureItem[] => {
	const failure = (
		file: string,
		error: TestError,
		said = error.message,
	): FailureItem => ({
		stage: "test",
		file,
		...(error.line === undefined ? {} : { line: error.line }),
		code: error.name,
		message: [said, ...(error.diff === undefined ? [] : [error.diff])]
			.join("\n")
			.replaceAll(`${repoRoot}/`, ""),
	});

	return [
		...report.files.flatMap(({ path, errors, tests }) => [
			...errors.map((error) => failure(path, error)),
			...tests.flatMap((test) =>
				test.errors.map((error) =>
					failure(path, error, `${test.name}: ${error.message}`),
				),
			),
		]),
		...(report.unhandled ?? []).map((error) => failure(error.path, error)),
	];
};
