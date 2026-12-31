import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { GateAdapter } from "../../core/index.ts";
import type { GateSetup } from "../../gates/index.ts";
import {
	BrokenToolError,
	gateResult,
	readReport,
	runForReport,
} from "../../gates/index.ts";
import { TEST_REPORT_FILE } from "./files.ts";
import { ranOutOfTime } from "./ran-out-of-time.ts";
import { readTestReport } from "./read-test-report.ts";
import { TestReportSchema } from "./reports.ts";

const REPORTER = fileURLToPath(
	new URL(`./vitest-reporter${extname(import.meta.filename)}`, import.meta.url),
);

export const testGate = ({
	runTool,
	scope,
	pendingOracles,
}: GateSetup): GateAdapter => ({
	stage: "test",
	async run(repoRoot, oraclePaths) {
		const selection =
			scope.kind === "changed"
				? ["related", "--run", ...scope.files, ...oraclePaths]
				: ["run"];
		const command = {
			tool: join(repoRoot, "node_modules/.bin/vitest"),
			args: [
				...selection,
				"--passWithNoTests=false",
				`--reporter=${REPORTER}`,
				/** A full path, as each package reads a short one from its own folder. */
				...pendingOracles.map((path) => `--exclude=${join(repoRoot, path)}`),
			],
			cwd: repoRoot,
		};
		let { exitCode, report } = await runForReport(
			runTool,
			command,
			TEST_REPORT_FILE,
		);
		let results = readReport("vitest", report, TestReportSchema);
		if (ranOutOfTime(results)) {
			({ exitCode, report } = await runForReport(
				runTool,
				command,
				TEST_REPORT_FILE,
			));
			results = readReport("vitest", report, TestReportSchema);
		}
		const reportedPaths = new Set(results.files.map((file) => file.path));
		const missing = oraclePaths.filter((path) => !reportedPaths.has(path));
		if (missing.length > 0) {
			throw new BrokenToolError(
				"vitest",
				`it did not run: ${missing.join(", ")}`,
			);
		}
		return gateResult({
			stage: "test",
			tool: "vitest",
			exitCode,
			failures: readTestReport(results, repoRoot),
		});
	},
});
