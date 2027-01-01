import {
	adviceOn,
	type FailurePacket,
	type LlmClient,
	listenTo,
	standingAdvice,
} from "../core/index.ts";
import { formatMinimalFixTask, TimedOutError } from "../gates/index.ts";
import {
	diagnose,
	type Patch,
	PatchKind,
	RatchetController,
	type RatchetStep,
	StepKind,
} from "../ratchet/index.ts";
import { bestWork } from "./best-work.ts";
import { describeWork } from "./describe-work.ts";
import {
	type HandIn,
	type Sandbox,
	type SliceBuild,
	type SliceOutcome,
	SliceStatus,
	type TryRecord,
} from "./execution-types.ts";
import { pathsNamedIn } from "./files-named-in.ts";
import { namesIn } from "./names-in.ts";

/** The most characters of types a model is shown. */
const MOST_SIGNATURES = 12_000;
/** The most characters of the files that tests read as they run. */
const MOST_READ_BY_TESTS = 12_000;

/** What mends have added to what the model is given. */
interface Given {
	/** Files it is shown, but may not write. */
	readonly shown: readonly string[];
	/** Files it may write besides those in the plan. */
	readonly widened: readonly string[];
	/** Earlier failures to keep in mind. */
	readonly failures: readonly FailurePacket[];
}

const mended = (given: Given, patch: Patch): Given => {
	switch (patch.kind) {
		case PatchKind.showFailures:
			return { ...given, failures: patch.failures };
		case PatchKind.showFiles:
			return { ...given, shown: [...given.shown, ...patch.paths] };
		case PatchKind.widenScope:
			return { ...given, widened: [...given.widened, ...patch.paths] };
	}
};

interface FileText {
	readonly path: string;
	readonly text: string;
}

/** Leaves out each file that there is no room left for. */
const withinRoom = (files: readonly FileText[]): FileText[] => {
	let left = MOST_READ_BY_TESTS;
	return files.filter(({ text }) => {
		if (text.length > left) return false;
		left -= text.length;
		return true;
	});
};

const unique = (paths: readonly string[]): string[] => [...new Set(paths)];

/** How the work stands between tries. */
interface Standing {
	/** What the work fails. None before there is work, as what fails then is only that it is not done. */
	readonly toMend: FailurePacket | undefined;
	readonly unusable?: string | undefined;
}

const describe = async (
	build: SliceBuild,
	{ shown, widened, failures }: Given,
	{ toMend, unusable }: Standing,
) => {
	const { slice, sandbox, curator, repoRoot, isIgnored, addedTests } = build;
	const tests = [...slice.harness.readonly_oracle_paths, ...(addedTests ?? [])];
	const writable = [...slice.harness.allowed_write_globs, ...widened];
	const files = unique([
		...writable,
		...sandbox.changes().map(({ path }) => path),
		...shown,
	]);
	const read = (paths: readonly string[]): FileText[] =>
		paths.flatMap((path) => {
			const result = sandbox.read(path);
			return result.ok ? [{ path, text: result.text }] : [];
		});
	const sourceLine = (file: string, line: number) => {
		const result = sandbox.read(file);
		return result.ok ? result.text.split("\n")[line - 1] : undefined;
	};
	const { formatted, paths } = await curator.curate(
		repoRoot,
		[...files, ...tests],
		MOST_SIGNATURES,
		{
			isIgnored,
			named: namesIn(
				[
					slice.alm.plain_english_deliverable,
					...slice.alm.acceptance_criteria,
					...(build.agreed?.values() ?? []),
				],
				(toMend?.items ?? []).map(({ message }) => message),
			),
		},
	);
	const already = [...files, ...tests, ...paths];
	const readByTests = withinRoom(
		read(
			unique(
				read(tests).flatMap(({ path, text }) => pathsNamedIn(path, text)),
			).filter((path) => !already.includes(path) && !isIgnored(path)),
		),
	);
	const earlier = failures.filter(
		({ fingerprint }) => fingerprint !== toMend?.fingerprint,
	);
	const work = describeWork({
		slice,
		agreed: build.agreed,
		writable,
		tests: read(tests),
		files: [...read(files), ...readByTests],
		signatures: formatted,
		failure: [
			...(toMend ? [] : [`# These tests must pass\n${tests.join("\n")}`]),
			...[...earlier, ...(toMend ? [toMend] : [])].map((failure) =>
				formatMinimalFixTask(failure, sourceLine),
			),
			...(unusable
				? [
						`# Your last reply could not be used, and changed nothing\n${unusable}`,
					]
				: []),
		].join("\n\n"),
	});
	const seen = [...files, ...readByTests.map(({ path }) => path), ...tests];
	return { work, writable, seen };
};

/** The work, and what its owner has learned to tell this model. The next model is not told what was meant for this one. */
const withAdvice = (
	work: string,
	{ advice = [] }: SliceBuild,
	model: LlmClient,
	packets: readonly FailurePacket[],
): string => {
	const all = [...advice, ...(model.advice ?? [])];
	const said = [...standingAdvice(all), ...adviceOn(all, packets)];
	return said.length === 0
		? work
		: [work, "# Advice", ...said.map((one) => `- ${one}`)].join("\n");
};

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

const unseenFiles = (
	sandbox: Sandbox,
	{ items }: FailurePacket,
	sent: string,
): string[] =>
	unique(items.map(({ file }) => file)).filter(
		(file) => !sent.includes(`: ${file}\n`) && sandbox.read(file).ok,
	);

type Tried = Pick<TryRecord, "result" | "took" | "ended">;

const resultOf = async (
	{ sandbox, execute, check }: SliceBuild,
	model: LlmClient,
	work: string,
): Promise<Tried> => {
	const startedAt = performance.now();
	let handedInAt = startedAt;
	let handIn: HandIn | undefined;
	const judged = async (): Promise<TryRecord["result"]> => {
		try {
			handIn = await execute({ model, work, sandbox });
		} catch (error) {
			return { error: messageOf(error), from: "model" };
		} finally {
			handedInAt = performance.now();
		}
		if (!handIn.ok) return { unusable: handIn.problem };
		try {
			return await check(sandbox.changes());
		} catch (error) {
			/** Code that never ends is the model's doing. Any other fault is the tool's own. */
			const from = error instanceof TimedOutError ? "model" : "check";
			return { error: messageOf(error), from };
		}
	};
	const result = await judged();
	return {
		result,
		took: {
			model: Math.round(handedInAt - startedAt),
			check: Math.round(performance.now() - handedInAt),
		},
		...(handIn?.ended && { ended: handIn.ended }),
	};
};

const tryOnce = async (
	build: SliceBuild,
	model: LlmClient,
	work: string,
): Promise<Omit<TryRecord, "tier" | "next">> => {
	const heard = listenTo(model);
	const { result, ...rest } = await resultOf(build, heard.model, work);
	const sent = heard.sent() ?? work;
	const unseen =
		"packet" in result ? unseenFiles(build.sandbox, result.packet, sent) : [];
	return {
		sent,
		replies: heard.replies,
		...(heard.wasCut() && { wasCut: true }),
		result,
		unseen,
		...rest,
	};
};

/** What to do after a try. Nothing, once the slice passes. */
const stepAfter = async (
	ratchet: RatchetController,
	result: TryRecord["result"],
): Promise<RatchetStep | undefined> => {
	if ("error" in result)
		return result.from === "model"
			? ratchet.moveUp(result.error)
			: { kind: StepKind.abort, reason: result.error };
	if ("unusable" in result) return ratchet.afterUnusable();
	return result.passed ? undefined : ratchet.afterFailure(result.packet);
};

/** A reply that could not be used changes nothing, so what failed before it still does. */
const standingAfter = (
	result: TryRecord["result"],
	{ toMend }: Standing,
	best: ReturnType<typeof bestWork>,
): Standing => {
	if ("unusable" in result) return { toMend, unusable: result.unusable };
	if (!("packet" in result)) return { toMend };
	best.checked(result.packet);
	return { toMend: result.packet };
};

const failuresIn = (given: Given, { toMend }: Standing): FailurePacket[] => [
	...given.failures,
	...(toMend ? [toMend] : []),
];

const run = async (build: SliceBuild): Promise<SliceOutcome> => {
	const { slice, sandbox } = build;
	const first = await build.check([]);
	if (first.passed) return { status: SliceStatus.alreadyPassing };

	const models = [...build.models];
	let model = models.shift();
	let standing: Standing = { toMend: undefined };
	let given: Given = { shown: build.buildsOn, widened: [], failures: [] };

	const best = bestWork(first.packet, sandbox);
	const ratchet = new RatchetController({
		maxIterations: slice.harness.max_ratchet_iterations,
		maxTriagePatches: build.maxTriagePatches,
		tiersAbove: models.length,
		diagnose: async (failures) => {
			const { work, writable, seen } = await describe(build, given, {
				toMend: standing.toMend,
			});
			return diagnose({
				model: build.triageModel,
				work: slice.alm.plain_english_deliverable,
				shown: work,
				failures,
				limits: {
					writable,
					oracles: [...build.oracles, ...(build.addedTests ?? [])],
					oneWayDoors: build.oneWayDoors,
					shown: seen,
					fileExists: (path) => sandbox.read(path).ok,
					isIgnored: build.isIgnored,
				},
			});
		},
	});

	let tier = 0;
	while (model) {
		const { work } = await describe(build, given, standing);
		const tried = await tryOnce(
			build,
			model,
			withAdvice(work, build, model, failuresIn(given, standing)),
		);
		standing = standingAfter(tried.result, standing, best);
		const step = await stepAfter(ratchet, tried.result);
		build.onTry?.({ tier, ...tried, ...(step && { next: step }) });
		if (!step) return { status: SliceStatus.passed };
		if (step.kind === StepKind.abort)
			return { status: SliceStatus.stopped, reason: step.reason };
		if (step.kind === StepKind.escalate) {
			model = models.shift();
			tier += 1;
			/** It starts from the best work so far, and is told what that failed. */
			standing = { toMend: best.goBack() };
		}
		if (step.kind === StepKind.patch) {
			given = mended(given, step.patch);
			sandbox.widen(given.widened);
		}
	}
	return {
		status: SliceStatus.stopped,
		reason: "No model in the list may build this",
	};
};

export const buildSlice = async (build: SliceBuild): Promise<SliceOutcome> => {
	let outcome: SliceOutcome;
	try {
		outcome = await run(build);
	} catch (error) {
		outcome = {
			status: SliceStatus.stopped,
			reason: messageOf(error),
		};
	}
	if (outcome.status !== SliceStatus.stopped) return outcome;
	try {
		build.onStopped?.(build.sandbox.changes());
		build.sandbox.restore();
		return outcome;
	} catch (error) {
		return { ...outcome, reason: `${outcome.reason}. ${messageOf(error)}` };
	}
};
