import { join } from "node:path";
import type { GateAdapter } from "../../core/index.ts";
import type { GateSetup } from "../../gates/index.ts";
import { gateResult } from "../../gates/index.ts";
import { parseTsc } from "./parse-tsc.ts";

export const typeGate = ({
	runTool,
	pendingOracles,
}: GateSetup): GateAdapter => ({
	stage: "build",
	async run(repoRoot) {
		const { exitCode, stdout } = await runTool({
			tool: join(repoRoot, "node_modules/.bin/tsc"),
			args: [
				"--noEmit",
				"--incremental",
				"--tsBuildInfoFile",
				"node_modules/.cache/ratchet/tsc.tsbuildinfo",
				"--pretty",
				"false",
			],
			cwd: repoRoot,
		});

		const allFailures = parseTsc(stdout);
		const filteredFailures = allFailures.filter(
			(f) => !pendingOracles.includes(f.file),
		);

		if (
			allFailures.length > 0 &&
			filteredFailures.length === 0 &&
			exitCode !== 0
		) {
			return { passed: true };
		}

		return gateResult({
			stage: "build",
			tool: "tsc",
			exitCode,
			failures: filteredFailures,
		});
	},
});
