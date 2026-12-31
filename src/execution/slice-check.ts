import type { CompiledSlice, GateStage } from "../core/index.ts";
import type {
	GateResult,
	GateSetup,
	GatesFor,
	RunTool,
} from "../gates/index.ts";
import { runChecks } from "../gates/index.ts";
import { changedLines } from "./changed-lines.ts";
import type { FileChange } from "./execution-types.ts";

export const sliceCheck =
	({
		packFor,
		runTool,
		repoRoot,
		slice,
		pendingOracles,
		lockName,
		note = (whole) => whole(),
	}: {
		readonly packFor: GatesFor;
		readonly runTool: RunTool;
		readonly repoRoot: string;
		readonly slice: CompiledSlice;
		readonly pendingOracles: readonly string[];
		readonly lockName: string;
		/** Told of the check of the whole project, which it runs. */
		readonly note?: (whole: () => Promise<GateResult>) => Promise<GateResult>;
	}): ((changes: readonly FileChange[]) => Promise<GateResult>) =>
	async (changes) => {
		const harness = slice.harness;
		const lines = changedLines(changes);
		const check = (scope: GateSetup["scope"], wanted: GateStage[]) => {
			const { gates, checks } = packFor({
				runTool,
				scope,
				pendingOracles,
				changedLines: lines,
				mutationThreshold: harness.mutation_threshold,
			});
			return runChecks({
				gates,
				...(scope.kind === "all" && { checks }),
				/** What can only check everything does so once, when the rest has passed. */
				wanted: wanted.filter(
					(stage) => scope.kind === "all" || !gates[stage]?.isWhole,
				),
				repoRoot,
				oraclePaths: harness.readonly_oracle_paths,
				lockName,
			});
		};

		if (changes.length > 0) {
			const result = await check(
				{ kind: "changed", files: changes.map((change) => change.path) },
				harness.gates.filter((stage) => stage !== "mutation"),
			);
			if (!result.passed) return result;
		}
		return note(() => check({ kind: "all" }, harness.gates));
	};
