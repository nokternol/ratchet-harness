import { join } from "node:path";
import {
	type FailureItem,
	type GateAdapter,
	PLANS_FOLDER,
} from "../../core/index.ts";
import type { GateSetup } from "../../gates/index.ts";
import { gateResult, readReport } from "../../gates/index.ts";
import { importFaults } from "./import-rules.ts";
import { readLintReport } from "./read-lint-report.ts";
import { LintReportSchema } from "./reports.ts";

/** The harness's own files: a locked plan, or the plan file it was made from. */
const isPlanFile = (path: string): boolean =>
	path.startsWith(`${PLANS_FOLDER}/`) || /^plans\/[^/]+\.md$/.test(path);

export const lintGate = ({
	runTool,
	scope,
	pendingOracles,
}: GateSetup): GateAdapter => ({
	stage: "lint",
	mend: "npx biome check --write",
	async run(repoRoot) {
		const { exitCode, stdout } = await runTool({
			tool: join(repoRoot, "node_modules/.bin/biome"),
			args:
				scope.kind === "changed"
					? [
							"check",
							"--write",
							"--reporter=json",
							"--no-errors-on-unmatched",
							...scope.files,
						]
					: ["check", "--reporter=json"],
			cwd: repoRoot,
		});
		const report = readReport("biome", stdout, LintReportSchema);
		const found = exitCode === 0 ? [] : readLintReport(report);
		const isOwnFault = ({ file }: FailureItem) =>
			!isPlanFile(file) && !pendingOracles.includes(file);
		const isAsked = ({ file }: FailureItem) =>
			scope.kind === "all" || scope.files.includes(file);
		const failures = [
			...found.filter(isOwnFault),
			...(await importFaults(runTool, repoRoot)).filter(isAsked),
		];
		if (failures.length === 0 && (exitCode === 0 || found.length > 0))
			return { passed: true };
		return gateResult({
			stage: "lint",
			tool: "biome",
			exitCode: exitCode || 1,
			failures,
		});
	},
});
