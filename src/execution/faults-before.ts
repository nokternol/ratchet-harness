import { existsSync } from "node:fs";
import { join } from "node:path";
import type { CompiledSlice, FailureItem } from "../core/index.ts";
import { type GatesFor, type RunTool, runChecks } from "../gates/index.ts";

const inWords = ({ file, line, message }: FailureItem): string =>
	`- ${file}${line === undefined ? "" : `:${line}`}: ${message}`;

/** What is wrong with the project before any work starts, in words for its owner. A model that is sent such a fault is blamed for what it did not do, and may not mend. Faults in files that are still to be built are left out. */
export const faultsBefore = async ({
	waiting,
	packFor,
	runTool,
	repoRoot,
	lockName,
}: {
	/** The slices not built yet. */
	readonly waiting: readonly CompiledSlice[];
	readonly packFor: GatesFor;
	readonly runTool: RunTool;
	readonly repoRoot: string;
	readonly lockName: string;
}): Promise<string | undefined> => {
	if (waiting.length === 0) return undefined;
	const pendingOracles = waiting.flatMap(
		({ harness }) => harness.readonly_oracle_paths,
	);
	const { gates, checks } = packFor({
		runTool,
		scope: { kind: "all" },
		pendingOracles,
		changedLines: [],
	});
	const result = await runChecks({
		gates,
		checks,
		/** Nothing has changed, so there is nothing for mutation testing to look at. */
		wanted: [
			...new Set(waiting.flatMap(({ harness }) => harness.gates)),
		].filter((stage) => stage !== "mutation"),
		repoRoot,
		oraclePaths: [],
		lockName,
	});
	if (result.passed) return undefined;
	const toBuild = new Set([
		...pendingOracles,
		...waiting.flatMap(({ harness }) => harness.allowed_write_globs),
	]);
	const { stage, items } = result.packet;
	/** A check that names no file cannot say whether the fault is the missing work itself. */
	const faults = items.filter(
		({ file }) => !toBuild.has(file) && existsSync(join(repoRoot, file)),
	);
	if (faults.length === 0) return undefined;
	const failed = [...Object.values(gates), ...(checks ?? [])].find(
		(gate) => gate?.stage === stage,
	);
	return [
		`The project fails its ${stage} check before any work starts, so no model was asked:`,
		...faults.map(inWords),
		...(failed?.mend ? [`This mends what it can: ${failed.mend}`] : []),
		"Mend it, then run this again",
	].join("\n");
};
