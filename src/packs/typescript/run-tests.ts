import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { z } from "zod";
import type { TestRun } from "../../core/index.ts";
import {
	BrokenToolError,
	type RunTool,
	readReport,
	runForReport,
} from "../../gates/index.ts";

const assertionResultSchema = z.object({
	title: z.string(),
	status: z.string(),
});

const testResultSchema = z.object({
	name: z.string().optional(),
	status: z.string(),
	message: z.string().optional(),
	assertionResults: z.array(assertionResultSchema),
});

const vitestReportSchema = z.object({
	testResults: z.array(testResultSchema),
});

const toTestState = (status: string): TestRun["state"] => {
	if (status === "passed") return "passed";
	if (status === "failed") return "failed";
	return "skipped";
};

const parseTestRuns = (report: string | undefined, file: string): TestRun[] => {
	const parsed = readReport("vitest", report, vitestReportSchema);
	if (parsed.testResults.length === 0) {
		throw new BrokenToolError("vitest", `${file} did not load`);
	}
	const runs: TestRun[] = [];
	for (const suite of parsed.testResults) {
		if (suite.status === "failed" && suite.assertionResults.length === 0) {
			throw new BrokenToolError(
				"vitest",
				suite.message || `${file} did not load`,
			);
		}
		for (const assertion of suite.assertionResults) {
			runs.push({
				name: assertion.title,
				state: toTestState(assertion.status),
			});
		}
	}
	return runs;
};

/** Runs one Vitest file and returns what became of each test. */
export const runTests =
	(runTool: RunTool) =>
	async (repoRoot: string, file: string): Promise<TestRun[]> => {
		const tempDir = mkdtempSync(join(tmpdir(), "ratchet-vitest-"));
		const reportFile = relative(repoRoot, join(tempDir, "report.json"));
		try {
			const { report } = await runForReport(
				runTool,
				{
					tool: join(repoRoot, "node_modules", ".bin", "vitest"),
					args: ["run", file, "--reporter=json", `--outputFile=${reportFile}`],
					cwd: repoRoot,
				},
				reportFile,
			);
			return parseTestRuns(report, file);
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	};
