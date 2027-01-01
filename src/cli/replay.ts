import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describeProblem, readPlan } from "../compiler/index.ts";
import { type ExecutionPlan, PLANS_FOLDER } from "../core/index.ts";
import {
	type Call,
	eventInWords,
	layOutCopy,
	summaryOf,
} from "../diagnostics/index.ts";
import { type RunTool, toolRunner } from "../gates/index.ts";
import { commitNamed, repoFiles, startRepo, textAt } from "../git/index.ts";
import { type Replayed, readStart, traceFolder } from "../look-back/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { run } from "./run.ts";

/** How often a call that has not ended is spoken of. */
const STILL_MS = 30_000;
/** A command that is quicker and ends well is kept in the log only. */
const WORTH_A_LINE_MS = 1000;

/** The files that only this step makes, its tests among them. */
const ownFiles = ({ slices }: ExecutionPlan, step: string): string[] => {
	const madeBy = (isWanted: (id: string) => boolean) =>
		slices
			.filter(({ id }) => isWanted(id))
			.flatMap(({ harness }) => [
				...harness.allowed_write_globs,
				...harness.readonly_oracle_paths,
			]);
	const others = new Set(madeBy((id) => id !== step));
	return madeBy((id) => id === step).filter((path) => !others.has(path));
};

/** A copy of the project as it was before the step. When no trace says how that was, its own files are as last committed, or gone. */
const copyBefore = async (
	repoRoot: string,
	planId: string,
	own: readonly string[],
	start: ReturnType<typeof readStart>,
	runTool: RunTool,
): Promise<string> => {
	const folder = join(PLANS_FOLDER, planId);
	const planFiles = readdirSync(join(repoRoot, folder), {
		recursive: true,
		withFileTypes: true,
	})
		.filter((entry) => entry.isFile())
		.map(({ parentPath, name }) =>
			join(parentPath, name).slice(repoRoot.length + 1),
		);
	const files = await repoFiles(runTool, repoRoot);
	const copy = layOutCopy(
		repoRoot,
		[...new Set([...files, ...planFiles])],
		start ? Object.keys(start) : own,
	);
	const put = (path: string, text: string) => {
		mkdirSync(dirname(join(copy, path)), { recursive: true });
		writeFileSync(join(copy, path), text);
	};
	try {
		await startRepo(runTool, copy);
		if (start) {
			for (const [path, text] of Object.entries(start))
				if (text !== null) put(path, text);
			return copy;
		}
		const commit = await commitNamed(runTool, repoRoot);
		for (const path of commit ? own : []) {
			const text = await textAt(runTool, repoRoot, commit ?? "", path);
			if (text !== undefined) put(path, text);
		}
		return copy;
	} catch (error) {
		rmSync(copy, { recursive: true, force: true });
		throw error;
	}
};

/** Says what is worth a line as it happens, and what has not ended yet. */
const teller = (say: (line: string) => void) => {
	const open = new Map<number, { call: Call; since: number }>();
	const timer = setInterval(() => {
		for (const { call, since } of open.values())
			say(eventInWords(call, call.from + performance.now() - since));
	}, STILL_MS);
	return {
		tell: (call: Call): void => {
			if (call.to === undefined) {
				open.set(call.id, { call, since: performance.now() });
				if (call.kind === "model") say(eventInWords(call));
				return;
			}
			open.delete(call.id);
			const isQuick = call.to - call.from < WORTH_A_LINE_MS;
			if (call.kind === "model" || call.error !== undefined || !isQuick)
				say(eventInWords(call));
		},
		stop: () => clearInterval(timer),
	};
};

const tracesOf = ({ cacheFolder, repoRoot }: Place, planId: string): string =>
	traceFolder(join(cacheFolder, "replays"), repoRoot, planId);

/** Does one step of a plan again, in a copy of the project, and reports what happens. It looks for nothing in particular. */
export const replay = async (
	planId: string,
	step: string,
	place: Place,
	say: (line: string) => void,
	onEnd?: (calls: readonly Call[]) => void,
): Promise<Ending> => {
	const { repoRoot, timeoutMs } = place;
	const result = readPlan(repoRoot, planId);
	if (!result.ok)
		return {
			exitCode: 2,
			text: result.problems.map(describeProblem).join("\n"),
		};
	const { execution_order } = result.value;
	const only =
		execution_order.find((id) => id === step) ??
		execution_order[Number(step) - 1];
	if (only === undefined)
		return {
			exitCode: 2,
			text: [
				`Say which step to replay: ratchet replay ${planId} <step>`,
				...execution_order.map((id, index) => `  ${index + 1} ${id}`),
			].join("\n"),
		};

	const start = readStart(
		traceFolder(join(place.cacheFolder, "runs"), repoRoot, planId),
		only,
	);
	const copy = await copyBefore(
		repoRoot,
		planId,
		ownFiles(result.value, only),
		start,
		toolRunner(timeoutMs),
	);
	const traces = tracesOf(place, planId);
	/** Only the newest replay of a plan is kept. */
	rmSync(traces, { recursive: true, force: true });
	const telling = teller(say);
	let calls: readonly Call[] = [];
	let end = 0;
	try {
		say(
			`Replaying ${only} in a copy of the project, from how its files were ${start ? "when it was last built" : "when last committed, as it left no trace"}`,
		);
		const { exitCode, text } = await run(
			planId,
			{ ...place, repoRoot: copy },
			say,
			{
				fresh: true,
				only,
				traces,
				onCall: telling.tell,
				onEnd: (all, at) => {
					onEnd?.(all);
					calls = all;
					end = at;
				},
			},
		);
		return {
			exitCode,
			text: [text, ...(calls.length > 0 ? summaryOf(calls, end) : [])].join(
				"\n",
			),
		};
	} finally {
		telling.stop();
		rmSync(copy, { recursive: true, force: true });
	}
};

/** Replays a step for the look back, and leaves no trace of its own. */
export const replayed = async (
	planId: string,
	step: string,
	place: Place,
): Promise<Replayed> => {
	const said: string[] = [];
	let calls: readonly Call[] = [];
	const { text } = await replay(
		planId,
		step,
		place,
		(line) => said.push(line),
		(all) => {
			calls = all;
		},
	);
	rmSync(tracesOf(place, planId), { recursive: true, force: true });
	return { said: [...said, text].join("\n"), calls };
};
