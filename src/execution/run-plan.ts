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
import {
	type GateResult,
	type PackFor,
	type RunTool,
	runChecks,
} from "../gates/index.ts";
import { repoFiles } from "../git/index.ts";
import { buildSlice } from "./build-slice.ts";
import {
	type AddTests,
	checkWithGapsClosed,
} from "./check-with-gaps-closed.ts";
import { runDagHarness } from "./dag-harness.ts";
import {
	type Executor,
	type FileChange,
	type SliceOutcome,
	SliceStatus,
	type TryRecord,
} from "./execution-types.ts";
import { faultsBefore } from "./faults-before.ts";
import { oneReply } from "./one-reply.ts";
import { PACE } from "./pace.ts";
import { passTogether } from "./pass-together.ts";
import { PassedSlices, type PassStore } from "./passed-slices.ts";
import { sliceCheck } from "./slice-check.ts";
import { SliceSandbox } from "./slice-sandbox.ts";
import { toolLoop } from "./tool-loop.ts";

const Grade = ComplexityGradeSchema.enum;

export interface PlanRun {
	readonly plan: ExecutionPlan;
	/** The one slice to build, when it is not all of them. */
	readonly only?: string | undefined;
	readonly repoRoot: string;
	readonly packFor: PackFor;
	readonly runTool: RunTool;
	readonly lockName: string;
	/** The models that may do work of this grade, cheapest first. */
	readonly modelsFor: (grade: ComplexityGrade) => readonly LlmClient[];
	readonly triageModel: LlmClient;
	/** What the plan says of the files that a slice writes, by path. */
	readonly agreedFor?: (slice: CompiledSlice) => ReadonlyMap<string, string>;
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
	/** Where passes are kept for the next run. */
	readonly passes?: PassStore;
	/** Told how many slices are about to be checked, as their tests are there. */
	readonly onLooking?: (count: number) => void;
	/** Told which slices need no work. */
	readonly onReady?: (ids: readonly string[]) => void;
	/** Told of each slice that is about to be built. */
	readonly onStart?: (slice: CompiledSlice) => void;
	/** Told that the tests of a slice, which were not there, now are. */
	readonly onTestsWritten?: () => void;
	/** Given the work of a slice that stopped, before it is taken out of the project. */
	readonly onStopped?: (id: string, work: readonly FileChange[]) => void;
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
				idleTurns: PACE.idleTurns,
				mostMs: PACE.mostTryMs,
			});
		}
		case Grade.T3_ARCHITECTURAL: {
			const files = await repoFiles(run.runTool, run.repoRoot);
			return toolLoop({
				mayRead: (path) => files.includes(path) || addedTests.includes(path),
				listFiles: async () => [...files, ...addedTests],
				idleTurns: PACE.idleTurns,
				mostMs: PACE.mostTryMs,
			});
		}
	}
};

type Note = (
	slices: readonly CompiledSlice[],
	whole: () => Promise<GateResult>,
) => Promise<GateResult>;

/** The slices whose tests are there, and are still the ones that the plan lists. */
const withTests = async ({
	plan,
	repoRoot,
	prepare,
	onLooking,
}: PlanRun): Promise<CompiledSlice[]> => {
	const there = plan.slices.filter(({ harness }) =>
		harness.readonly_oracle_paths.every((path) =>
			existsSync(join(repoRoot, path)),
		),
	);
	if (there.length < 2) return [];
	onLooking?.(there.length);
	const ready: CompiledSlice[] = [];
	for (const slice of there)
		if ((await prepare?.(slice))?.ok !== false) ready.push(slice);
	return ready;
};

/** The slices that need no work: those that passed before, if nothing has changed, or those that pass now when checked together. */
const alreadyPassing = async (
	run: PlanRun,
	passed: PassedSlices | undefined,
	note: Note,
): Promise<readonly CompiledSlice[]> => {
	const known = (await passed?.recall()) ?? [];
	if (known.length > 0) return known;
	const { plan, packFor, runTool, repoRoot, lockName } = run;
	const ready = await withTests(run);
	return passTogether(ready, (slices) => {
		const { gates, checks } = packFor({
			runTool,
			scope: { kind: "all" },
			pendingOracles: plan.slices
				.filter((one) => !slices.includes(one))
				.flatMap(({ harness }) => harness.readonly_oracle_paths),
			changedLines: [],
		});
		return note(slices, () =>
			runChecks({
				gates,
				checks,
				/** Nothing has changed, so there is nothing for mutation testing to look at. */
				wanted: [
					...new Set(slices.flatMap(({ harness }) => harness.gates)),
				].filter((stage) => stage !== "mutation"),
				repoRoot,
				oraclePaths: slices.flatMap(
					({ harness }) => harness.readonly_oracle_paths,
				),
				lockName,
			}),
		);
	});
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

	const passed = run.passes && new PassedSlices(plan.slices, run.passes);
	const note = (
		slices: readonly CompiledSlice[],
		whole: () => Promise<GateResult>,
	) => (passed ? passed.note(slices, whole) : whole());

	const passing = (await alreadyPassing(run, passed, note)).map(({ id }) => id);
	run.onReady?.(passing);
	const faults = await faultsBefore({
		waiting: plan.slices.filter(
			({ id }) => !passing.includes(id) && (!run.only || id === run.only),
		),
		...{ packFor, runTool, repoRoot, lockName },
	});
	if (faults) throw new Error(faults);
	const hasTests = ({ harness }: CompiledSlice) =>
		harness.readonly_oracle_paths.every((path) =>
			existsSync(join(repoRoot, path)),
		);

	return runDagHarness({
		plan,
		passing,
		only: run.only,
		...(run.onOutcome ? { onOutcome: run.onOutcome } : {}),
		build: async (slice, pendingOracles) => {
			run.onStart?.(slice);
			const hadTests = hasTests(slice);
			const prepared = await run.prepare?.(slice);
			if (prepared?.ok === false)
				return { status: SliceStatus.stopped, reason: prepared.problem };
			if (!hadTests && hasTests(slice)) run.onTestsWritten?.();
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
					note: (whole) => note([slice], whole),
				}),
				slice,
				repoRoot,
				run.addTests ?? (async () => undefined),
			);
			const outcome = await buildSlice({
				isIgnored: (path) =>
					!known.has(path) && existsSync(join(repoRoot, path)),
				slice,
				...(run.agreedFor && { agreed: run.agreedFor(slice) }),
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
				maxTriagePatches: PACE.triagePatches,
				onTry: (record) => run.onTry?.(slice, record),
				onStopped: (work) => run.onStopped?.(slice.id, work),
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
