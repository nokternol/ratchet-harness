import { existsSync } from "node:fs";
import { join } from "node:path";
import {
	type CompiledSlice,
	type ComplexityGrade,
	ComplexityGradeSchema,
	type ExecutionPlan,
	type LlmClient,
	matchesPath,
} from "../core/index.ts";
import { type PackFor, type RunTool, repoFiles } from "../gates/index.ts";
import { buildSlice } from "./build-slice.ts";
import {
	type AddTests,
	checkWithGapsClosed,
} from "./check-with-gaps-closed.ts";
import { runDagHarness } from "./dag-harness.ts";
import {
	type Executor,
	type SliceOutcome,
	SliceStatus,
	type TryRecord,
} from "./execution-types.ts";
import { oneReply } from "./one-reply.ts";
import { sliceCheck } from "./slice-check.ts";
import { SliceSandbox } from "./slice-sandbox.ts";
import { toolLoop } from "./tool-loop.ts";

const Grade = ComplexityGradeSchema.enum;
const MAX_TRIAGE_PATCHES = 2;
const MAX_TURNS = 30;

export interface PlanRun {
	readonly plan: ExecutionPlan;
	readonly repoRoot: string;
	readonly packFor: PackFor;
	readonly runTool: RunTool;
	readonly lockName: string;
	/** The models that may do work of this grade, cheapest first. */
	readonly modelsFor: (grade: ComplexityGrade) => readonly LlmClient[];
	readonly triageModel: LlmClient;
	/** Puts in place the tests that judge a slice. Nothing is built when it cannot. */
	readonly prepare?: (
		slice: CompiledSlice,
	) => Promise<
		{ readonly ok: true } | { readonly ok: false; readonly problem: string }
	>;
	/** Adds tests for what a slice's own tests let through. */
	readonly addTests?: AddTests;
	/** Told of the test files added for a slice that was built. */
	readonly onTestsAdded?: (id: string, files: readonly string[]) => void;
	readonly onOutcome?: (id: string, outcome: SliceOutcome) => void;
	/** Told of each try at a slice before the next one starts. */
	readonly onTry?: (slice: CompiledSlice, record: TryRecord) => void;
}

/** The files that the slices it needs were to write. */
const filesBuiltFor = (
	{ slices }: ExecutionPlan,
	{ depends_on }: CompiledSlice,
): string[] =>
	slices
		.filter(({ id }) => depends_on.includes(id))
		.flatMap(({ harness }) => harness.allowed_write_globs);

const executorFor = async (
	run: PlanRun,
	slice: CompiledSlice,
	/** Grows as tests are added. */
	addedTests: readonly string[],
): Promise<Executor> => {
	const { complexity, harness } = slice;
	switch (complexity) {
		case Grade.T1_MECHANICAL:
			return oneReply;
		case Grade.T2_INTEGRATION: {
			const listed = [
				...harness.allowed_write_globs,
				...harness.readonly_oracle_paths,
				...filesBuiltFor(run.plan, slice),
			];
			return toolLoop({
				mayRead: (path) =>
					addedTests.includes(path) ||
					listed.some((glob) => glob === path || matchesPath(path, glob)),
				maxTurns: MAX_TURNS,
			});
		}
		case Grade.T3_ARCHITECTURAL: {
			const files = await repoFiles(run.runTool, run.repoRoot);
			return toolLoop({
				mayRead: (path) => files.includes(path) || addedTests.includes(path),
				listFiles: async () => [...files, ...addedTests],
				maxTurns: MAX_TURNS,
			});
		}
	}
};

/** Builds every slice of a plan. Refuses before any model is asked if a slice has no model that may build it. */
export const runPlan = async (run: PlanRun) => {
	const { plan, repoRoot, packFor, runTool, lockName } = run;
	const unmanned = plan.slices.filter(
		({ complexity }) => run.modelsFor(complexity).length === 0,
	);
	if (unmanned.length > 0)
		throw new Error(
			`no model in the list may build: ${unmanned.map(({ id }) => id).join(", ")}`,
		);

	const oracles = plan.slices.flatMap(
		({ harness }) => harness.readonly_oracle_paths,
	);
	const pack = packFor({
		runTool,
		scope: { kind: "all" },
		pendingOracles: [],
		changedLines: [],
	});
	const { curator, protects = [], advice = [] } = pack;
	const oneWayDoors = [...pack.oneWayDoorGlobs, ...protects];

	return runDagHarness({
		plan,
		...(run.onOutcome ? { onOutcome: run.onOutcome } : {}),
		build: async (slice, pendingOracles) => {
			const prepared = await run.prepare?.(slice);
			if (prepared?.ok === false)
				return { status: SliceStatus.stopped, reason: prepared.problem };
			const known = new Set(await repoFiles(runTool, repoRoot));
			const {
				added: addedTests,
				check,
				undo,
			} = checkWithGapsClosed(
				sliceCheck({
					packFor,
					runTool,
					repoRoot,
					slice,
					pendingOracles,
					lockName,
				}),
				slice,
				repoRoot,
				run.addTests ?? (async () => undefined),
			);
			const outcome = await buildSlice({
				isIgnored: (path) =>
					!known.has(path) && existsSync(join(repoRoot, path)),
				slice,
				repoRoot,
				sandbox: new SliceSandbox({
					repoRoot,
					writable: slice.harness.allowed_write_globs,
					oracles,
					oneWayDoors,
				}),
				oracles,
				oneWayDoors,
				buildsOn: filesBuiltFor(plan, slice),
				models: run.modelsFor(slice.complexity),
				triageModel: run.triageModel,
				maxTriagePatches: MAX_TRIAGE_PATCHES,
				onTry: (record) => run.onTry?.(slice, record),
				execute: await executorFor(run, slice, addedTests),
				curator,
				advice,
				check,
				addedTests,
			});
			if (outcome.status === SliceStatus.stopped) undo();
			else if (addedTests.length > 0) {
				/** No later slice may change them. */
				oracles.push(...addedTests);
				run.onTestsAdded?.(slice.id, addedTests);
			}
			return outcome;
		},
	});
};
