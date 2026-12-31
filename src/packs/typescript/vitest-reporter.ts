import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";
import { stripVTControlCharacters as plain } from "node:util";
import type { Reporter, TestModule } from "vitest/node";
import { TEST_REPORT_FILE } from "./files.ts";
import type { TestReport } from "./reports.ts";

type VitestError = ReturnType<TestModule["errors"]>[number];
type ReportedError = TestReport["files"][number]["errors"][number];

const reported = (error: VitestError, testFile: string): ReportedError => {
	const line = error.stacks?.find(({ file }) => file === testFile)?.line;
	return {
		name: error.name ?? "Error",
		message: plain(error.message),
		...(typeof error.diff === "string" ? { diff: plain(error.diff) } : {}),
		...(line === undefined ? {} : { line }),
	};
};

/** Writes the results as a TestReport. Vitest's own JSON report leaves out the expected and received values. */
export default class RatchetReporter implements Reporter {
	onTestRunEnd(
		modules: readonly TestModule[],
		unhandled: readonly VitestError[],
	): void {
		const report: TestReport = {
			unhandled: unhandled.map((error) => {
				const file = error.stacks?.[0]?.file ?? modules[0]?.moduleId ?? "";
				return {
					...reported(error, file),
					path: relative(process.cwd(), file),
				};
			}),
			files: modules.map((module) => ({
				/** Vitest's own relative path starts at the test's package, not at the project. */
				path: relative(process.cwd(), module.moduleId),
				errors: module
					.errors()
					.map((error) => reported(error, module.moduleId)),
				tests: [...module.children.allTests()].map((test) => ({
					name: test.fullName,
					state: test.result().state,
					errors: (test.result().errors ?? []).map((error) =>
						reported(error, module.moduleId),
					),
				})),
			})),
		};
		mkdirSync(dirname(TEST_REPORT_FILE), { recursive: true });
		writeFileSync(TEST_REPORT_FILE, JSON.stringify(report));
	}
}
