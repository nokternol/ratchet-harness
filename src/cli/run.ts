import { existsSync } from "node:fs";
import { join } from "node:path";
import { describeProblem, readPlan, readWords } from "../compiler/index.ts";
import {
	type CompiledSlice,
	type ExecutionPlan,
	type LanguagePack,
	matchesPath,
} from "../core/index.ts";
import {
	runPlan,
	type SliceOutcome,
	SliceStatus,
	type TryRecord,
} from "../execution/index.ts";
import { type GateSetup, toolRunner } from "../gates/index.ts";
import { lookBack, needsLookBack, openRunLog } from "../look-back/index.ts";
import {
	modelsFor,
	strongestOf,
	type UserModel,
	userModels,
} from "../models/index.ts";
import { readPlanFile } from "../planning/index.ts";
import { closeGaps, testListIn, testWriter } from "../test-writer/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { isLanguagePack, loadPack } from "./load-pack.ts";
import { passStore } from "./pass-store.ts";
import { isAmended, planFile } from "./plan-place.ts";
import { testTools } from "./test-tools.ts";
import { protectedWrites, withLimits } from "./with-limits.ts";
import { withoutUnused } from "./without-unused.ts";

const describeOutcome = (outcome: SliceOutcome): string => {
	switch (outcome.status) {
		case SliceStatus.passed:
			return "passed";
		case SliceStatus.alreadyPassing:
			return "passes already";
		case SliceStatus.stopped:
			return `stopped: ${outcome.reason}`;
		case SliceStatus.skipped:
			return `skipped: it needs ${outcome.needs}`;
	}
};

/** Names the model that made a try. */
const namesOf =
	(models: readonly UserModel[]) =>
	({ complexity }: CompiledSlice, tier: number): string =>
		modelsFor(models, complexity)[tier]?.name ?? "unknown";

/** What a failed try came to. What is done next shows in the next line. */
const describeTry = (
	slice: CompiledSlice,
	{ tier, result }: TryRecord,
	nameOf: (slice: CompiledSlice, tier: number) => string,
): string => {
	const why =
		"error" in result
			? "gave no answer that could be checked"
			: `did not pass${result.passed ? "" : `: ${result.packet.stage}`}`;
	return `${slice.id}: ${nameOf(slice, tier)} ${why}`;
};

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
	leftOut: readonly string[],
): Ending => {
	const built = report.filter(
		({ outcome }) =>
			outcome.status === SliceStatus.passed ||
			outcome.status === SliceStatus.alreadyPassing,
	).length;
	const isDone = built === report.length;
	return {
		exitCode: isDone ? 0 : 1,
		text: [
			`${built} of ${report.length} slices built`,
			...leftOut,
			...(isDone
				? []
				: [
						`If the plan is at fault, mend ${planFile(planId)}, then run: ratchet next ${planId}. The owner approves the change, and what is built already is kept`,
					]),
		].join("\n"),
	};
};

export const run = async (
	planId: string,
	{ repoRoot, cacheFolder, lockName, timeoutMs, modelList, env }: Place,
	say: (line: string) => void,
	/** Whether to check again what passed before. */
	fresh = false,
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
	const models = userModels({ listPath: modelList, env, timeoutMs });
	/** The list is cheapest first, and the strongest is the best judge of why another is stuck. */
	const strongest = strongestOf(models);

	const nameOf = namesOf(models);
	const startedAt = new Date().toISOString().replaceAll(":", "-");
	const log = openRunLog(
		join(cacheFolder, "runs", `${startedAt}-${planId}-${process.pid}`),
		nameOf,
	);
	const runTool = toolRunner(timeoutMs);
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
	const writers = modelsFor(models, "T2_INTEGRATION").map(
		({ client }) => client,
	);
	const tools = testTools({ packFor, runTool, repoRoot, lockName });
	const report = await runPlan({
		plan,
		repoRoot,
		lockName,
		runTool,
		packFor,
		prepare: testWriter({ ...tools, list: tests.value, models: writers }),
		addTests: closeGaps({
			...tools,
			judge: strongest,
			mayWrite: (path) =>
				protectedWrites([path], protects, matchesPath).length === 0,
			models: writers,
		}),
		onTestsAdded: (id, files) =>
			say(
				`${id} was also given tests, from the plan's own words: ${files.join(", ")}`,
			),
		modelsFor: (grade) => modelsFor(models, grade).map(({ client }) => client),
		triageModel: strongest,
		passes: passStore({
			...{ repoRoot, cacheFolder, runTool, plan, fresh },
			words: approved,
		}),
		say,
		onTry: (slice, record) => {
			log.keep(slice, record);
			if (record.next) say(describeTry(slice, record, nameOf));
		},
		onOutcome: (id, outcome) => say(`${id} ${describeOutcome(outcome)}`),
	});
	const troubled = log.all().filter(({ tries }) => needsLookBack(tries));
	if (troubled.length > 0) {
		say("Looking back at what did not go as meant");
		const findings = await Promise.all(
			troubled.map(({ slice, tries }) =>
				lookBack(slice, tries, strongest, (tier) => nameOf(slice, tier)),
			),
		);
		for (const finding of findings) say(finding);
		if (!log.problem()) say(`Every try is kept in ${log.folder}`);
	}
	const problem = log.problem();
	if (problem) say(`The log could not all be kept: ${problem}`);
	return endingOf(report, planId, leftOut);
};
