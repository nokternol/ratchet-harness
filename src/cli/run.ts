import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describeProblem, readPlan, readWords } from "../compiler/index.ts";
import {
	type CompiledSlice,
	type ExecutionPlan,
	type LanguagePack,
	matchesPath,
} from "../core/index.ts";
import { type Call, recorder } from "../diagnostics/index.ts";
import { runPlan, SliceStatus } from "../execution/index.ts";
import { type GateSetup, toolRunner } from "../gates/index.ts";
import {
	lookBackPhase,
	openRunLog,
	type Replayed,
	traceFolder,
	type Watched,
} from "../look-back/index.ts";
import {
	modelsFor,
	strongestOf,
	type UserModel,
	userModels,
} from "../models/index.ts";
import { readPlanFile } from "../planning/index.ts";
import {
	closeGaps,
	contractsFor,
	type TestTry,
	testListIn,
	testWriter,
} from "../test-writer/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { isLanguagePack, loadPack } from "./load-pack.ts";
import { passStore } from "./pass-store.ts";
import { isAmended, planFile } from "./plan-place.ts";
import { progress } from "./progress.ts";
import { testTools } from "./test-tools.ts";
import { VERSION } from "./version.ts";
import { protectedWrites, withLimits } from "./with-limits.ts";
import { withoutUnused } from "./without-unused.ts";

const RATCHET = "https://github.com/nokternol/ratchet-harness";
const BETWEEN_PARTS = "_between";

/** Names the model that made a try. */
const namesOf =
	(models: readonly UserModel[]) =>
	({ complexity }: CompiledSlice, tier: number): string =>
		modelsFor(models, complexity)[tier]?.name ?? "unknown";

/** The files that a slice may write or is judged by, as they are now. */
const startOf = ({ harness }: CompiledSlice, repoRoot: string) =>
	Object.fromEntries(
		[...harness.allowed_write_globs, ...harness.readonly_oracle_paths].map(
			(path) => {
				const file = join(repoRoot, path);
				return [path, existsSync(file) ? readFileSync(file, "utf8") : null];
			},
		),
	);

/** Refuses, before any model is asked, a plan that would write what the project protects. */
const heldBack = (
	{ plan_id, slices }: ExecutionPlan,
	repoRoot: string,
	protects: readonly string[],
): Ending | undefined => {
	const isNew = (path: string) => !existsSync(join(repoRoot, path));
	const held = protectedWrites(
		slices.flatMap(({ harness }) => [
			...harness.allowed_write_globs,
			...harness.readonly_oracle_paths.filter(isNew),
		]),
		protects,
		matchesPath,
	);
	return held.length === 0
		? undefined
		: {
				exitCode: 2,
				text: `The project protects ${held.join(", ")}, so no model may write there. Mend ${planFile(plan_id)}, then run: ratchet next ${plan_id}`,
			};
};

const endingOf = (
	report: Awaited<ReturnType<typeof runPlan>>,
	planId: string,
	lines: readonly string[],
	leftOut: readonly string[],
	logFolder: string,
	only: string | undefined,
): Ending => {
	const isDone = report.every(
		({ outcome }) =>
			outcome.status === SliceStatus.passed ||
			outcome.status === SliceStatus.alreadyPassing,
	);
	return {
		exitCode: isDone ? 0 : 1,
		text: [
			...lines,
			...leftOut,
			...(isDone || only
				? only
					? [
							`Every call is in ${logFolder}, with what was sent and what came back`,
						]
					: []
				: [
						`Investigate each part not built before you go on. No model here can take it further`,
						`To see all that happens in one, run: ratchet replay ${planId} <part>`,
						`If the plan is at fault, mend ${planFile(planId)}, then run: ratchet next ${planId}. The owner approves the change, and what is built already is kept`,
						`If not, mend what stopped it, then run: ratchet run ${planId}`,
					]),
		].join("\n"),
	};
};

export const run = async (
	planId: string,
	{ repoRoot, cacheFolder, lockName, timeoutMs, modelList, env }: Place,
	say: (line: string) => void,
	{
		fresh = false,
		only,
		onCall,
		onEnd,
		replayStep,
		traces = traceFolder(join(cacheFolder, "runs"), repoRoot, planId),
	}: {
		/** The folder that keeps the traces. */
		readonly traces?: string;
		/** Whether to check again what passed before. */
		readonly fresh?: boolean;
		/** The one part to build, to see what happens. */
		readonly only?: string;
		/** Told of each call to a model and each command, as it starts and as it ends. */
		readonly onCall?: (call: Call) => void;
		/** Does one part again in a copy, and tells what happens. The look back uses it when the record does not show the cause. */
		readonly replayStep?: (id: string) => Promise<Replayed>;
		/** Given every call, and how long the run took in milliseconds. */
		readonly onEnd?: (calls: readonly Call[], took: number) => void;
	} = {},
): Promise<Ending> => {
	const result = readPlan(repoRoot, planId);
	if (!result.ok)
		return {
			exitCode: 2,
			text: result.problems.map(describeProblem).join("\n"),
		};

	if (isAmended(repoRoot, planId))
		say(
			`${planFile(planId)} has changed since the owner approved it. This builds what they approved. To have the change approved, run: ratchet next ${planId}`,
		);
	const approved = readWords(repoRoot, planId);
	const words = readPlanFile(approved);
	const tests = testListIn(words.ok ? words.plan : "");
	if (!tests.ok) return { exitCode: 2, text: tests.problems.join("\n") };
	const gatesFor = await loadPack(repoRoot);
	const listed = userModels({ listPath: modelList, env, timeoutMs });
	const nameOf = namesOf(listed);
	const log = openRunLog(traces);
	/** The part being built. Calls made between parts are kept under a name that no part can have. */
	let building = BETWEEN_PARTS;
	const recording = recorder((call) => {
		log.keepCall(building, call);
		onCall?.(call);
	});
	const models = listed.map((model) => ({
		...model,
		client: recording.model(model.name, model.client),
	}));
	/** The list is cheapest first, and the strongest is the best judge of why another is stuck. */
	const strongest = strongestOf(models);

	const runTool = recording.tool(toolRunner(timeoutMs));
	const packFor = (setup: GateSetup): LanguagePack => {
		const pack = gatesFor(setup);
		if (!isLanguagePack(pack))
			throw new Error(
				"ratchet.config.ts must give an id, oneWayDoorGlobs and a curator",
			);
		return pack;
	};
	const {
		missingTools,
		notUsed,
		limits,
		protects = [],
	} = packFor({
		runTool,
		scope: { kind: "all" },
		pendingOracles: [],
		changedLines: [],
	});
	const { plan, leftOut } = withoutUnused(
		withLimits(result.value, limits),
		notUsed,
	);
	const held = heldBack(plan, repoRoot, protects);
	if (held) return held;
	const stages = new Set(plan.slices.flatMap(({ harness }) => harness.gates));
	const missing = missingTools?.(repoRoot, [...stages]) ?? [];
	if (missing.length > 0)
		return {
			exitCode: 2,
			text: `Install what this plan's checks need first: ${missing.join("; ")}`,
		};
	const testModels = modelsFor(models, "T2_INTEGRATION");
	const writers = testModels.map(({ client }) => client);
	const writerName = (writer: number) => testModels[writer]?.name ?? "unknown";
	const tools = testTools({ packFor, runTool, repoRoot, lockName });
	const { slices, execution_order } = plan;
	const told = progress({
		slices: execution_order.flatMap(
			(id) => slices.find((slice) => slice.id === id) ?? [],
		),
		say,
		nameOf,
	});
	/** What was seen of each part, for the look back. */
	const watched = new Map<string, Watched>();
	const onTestTry = ({ id }: CompiledSlice, record: TestTry): void => {
		const name = writerName(record.writer);
		told.testTried(record, name);
		const part = watched.get(id);
		if (!part || record.faults.length === 0) return;
		part.notes.push(
			`Try ${record.attempt} at ${record.file} by ${name} was refused: ${record.faults.join("; ")}`,
		);
		/** A model had to hand it on. */
		part.isTroubled ||= record.writer > 0;
	};
	const report = await runPlan({
		plan,
		only,
		repoRoot,
		lockName,
		runTool,
		packFor,
		prepare: testWriter({
			...tools,
			list: tests.value,
			models: writers,
			onTry: onTestTry,
		}),
		addTests: closeGaps({
			...tools,
			judge: strongest,
			mayWrite: (path) =>
				protectedWrites([path], protects, matchesPath).length === 0,
			models: writers,
			onTry: onTestTry,
		}),
		onTestsAdded: (id, files) =>
			say(
				`  ${id} was also given tests, from the plan's own words: ${files.join(", ")}`,
			),
		modelsFor: (grade) => modelsFor(models, grade).map(({ client }) => client),
		triageModel: strongest,
		agreedFor: (slice) => {
			const { judged, unjudged } = contractsFor(slice, tests.value);
			return new Map([...judged, ...unjudged]);
		},
		...(!only && {
			passes: passStore({
				...{ repoRoot, cacheFolder, runTool, plan, fresh },
				words: approved,
			}),
		}),
		onLooking: told.looking,
		onReady: told.ready,
		onStart: (slice) => {
			building = slice.id;
			log.keepStart(slice.id, startOf(slice, repoRoot));
			watched.set(slice.id, { notes: [], isTroubled: false });
			told.start(slice);
		},
		onTestsWritten: told.testsWritten,
		onTry: (slice, record) => {
			log.keep(slice, record);
			told.tried(slice, record);
		},
		onStopped: log.keepWork,
		onOutcome: (id, outcome) => {
			building = BETWEEN_PARTS;
			const part = watched.get(id);
			if (part && outcome.status === SliceStatus.stopped) {
				part.isTroubled = true;
				part.notes.push(`It stopped: ${outcome.reason}`);
			}
			told.ended(id, outcome);
		},
	});
	onEnd?.(recording.calls(), recording.at());
	/** One part done again is watched, not looked back on, and its trace is for whoever asked. */
	if (!only) {
		await lookBackPhase({
			...{ slices, report, watched, log, nameOf, replayStep, say },
			raise: (id) =>
				`- Ratchet ${VERSION} is at fault, not your project. Raise it, or a pull request that mends it, at ${RATCHET}. Take out what is private first\n- Its trace is kept, so a mended Ratchet can be tried on it: ratchet replay ${planId} ${id}`,
			judge: strongest,
		});
		log.clearTrace(BETWEEN_PARTS);
	}
	const problem = log.problem();
	if (problem) say(`The log could not all be kept: ${problem}`);
	return endingOf(
		report,
		planId,
		told.ending(log.workOf),
		leftOut,
		log.folder,
		only,
	);
};
