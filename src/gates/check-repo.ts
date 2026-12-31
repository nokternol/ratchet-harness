import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_FILES, GateStageSchema } from "../core/index.ts";
import { checkOnce } from "./check-once.ts";
import type { GateResult, GateSetup, GatesFor } from "./gate-types.ts";
import { projectKey } from "./project-key.ts";
import { retryTimeout } from "./retry-timeout.ts";
import { runGates } from "./run-gates.ts";
import { savedResults } from "./saved-results.ts";
import { toolRunner } from "./tool-runner.ts";
import { withLock } from "./with-lock.ts";

/** How the project says it is checked. It may keep these files out of git, which a key would then not see. */
export const configText = (repoRoot: string): string[] =>
	CONFIG_FILES.map((file) => {
		const path = join(repoRoot, file);
		return existsSync(path) ? readFileSync(path, "utf8") : "";
	});

/** Checks a whole repo, unless the very same code was checked before. */
export const checkRepo = async ({
	packFor,
	repoRoot,
	cacheFolder,
	lockName,
	timeoutMs,
	fresh,
}: {
	readonly packFor: GatesFor;
	readonly repoRoot: string;
	readonly cacheFolder: string;
	readonly lockName: string;
	readonly timeoutMs: number;
	readonly fresh: boolean;
}): Promise<GateResult> => {
	const runTool = toolRunner(timeoutMs);
	const setup: GateSetup = {
		runTool,
		scope: { kind: "all" },
		pendingOracles: [],
		changedLines: [],
	};
	const { gates, checks, notUsed } = packFor(setup);
	const wanted = GateStageSchema.options.filter(
		(stage) => gates[stage] && !notUsed?.includes(stage),
	);
	return withLock(lockName, () =>
		checkOnce({
			keyOf: () =>
				projectKey(runTool, repoRoot, {
					gates: wanted,
					settings: configText(repoRoot),
				}),
			results: savedResults(cacheFolder),
			fresh,
			run: () =>
				retryTimeout(() =>
					runGates({
						gates,
						checks,
						wanted,
						repoRoot,
						oraclePaths: [],
					}),
				),
		}),
	);
};
