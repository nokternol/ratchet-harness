import { readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { GateAdapter } from "../../core/index.ts";
import type { GateSetup } from "../../gates/index.ts";
import {
	BrokenToolError,
	buildFailurePacket,
	readReport,
	runForReport,
	TimedOutError,
} from "../../gates/index.ts";
import {
	MUTANTS_SEEN_FILE,
	MUTATION_COPIES_FOLDER,
	MUTATION_REPORT_FILE,
} from "./files.ts";
import { findStryker } from "./find-stryker.ts";
import { linkedFolders } from "./linked-folders.ts";
import { mutationScore } from "./mutation-score.ts";
import { readMutants } from "./read-mutants.ts";
import { MutationReportSchema } from "./reports.ts";

/** Stryker stops at any file that is not code, such as package.json. */
const IS_CODE = /(?<!\.d)\.(?:[cm]?[jt]sx?|vue|svelte|html?):/;
const NOT_IMPORTED =
	"no test imports the changed code, so it cannot be judged. A test that only starts the program from outside is not enough";
const OUT_OF_TIME =
	"it ran out of time, though the code passed its tests. Too many lines changed, or its tests are slow";
const NOT_FOUND =
	"it is not installed where it can run. With TypeScript 7 or later in the project, it needs a folder of its own at ~/.local/share/stryker";

/** The last fault that Stryker printed, without its colours. */
const lastError = (stdout: string): string =>
	stripVTControlCharacters(stdout)
		.split("\n")
		.filter((line) => /\bERROR\b|Error:/.test(line))
		.at(-1)
		?.trim() ?? "";

/** Leaves the project as it was: a report or copy left there would fail its lint. Stryker leaves its copies when it fails. */
const takeAway = (repoRoot: string): void => {
	const report = join(repoRoot, MUTATION_REPORT_FILE);
	rmSync(report, { force: true });
	rmSync(join(repoRoot, MUTATION_COPIES_FOLDER), {
		recursive: true,
		force: true,
	});
	for (const folder of [dirname(report), dirname(dirname(report))])
		try {
			if (readdirSync(folder).length === 0) rmSync(folder, { recursive: true });
		} catch {
			// There is no such folder.
		}
};

const runTidily = async <T>(
	repoRoot: string,
	run: () => Promise<T>,
): Promise<T> => {
	try {
		return await run();
	} finally {
		takeAway(repoRoot);
	}
};

export const mutationGate = (setup: GateSetup): GateAdapter => ({
	stage: "mutation",
	async run(repoRoot) {
		const { runTool, mutationThreshold } = setup;
		const changedLines = setup.changedLines.filter((line) =>
			IS_CODE.test(line),
		);
		if (changedLines.length === 0) return { passed: true };

		const tool = findStryker(repoRoot);
		if (!tool) throw new BrokenToolError("stryker", NOT_FOUND);
		/** Stryker copies a link as a file, and stops when it leads to a folder. */
		const links = linkedFolders(repoRoot).map((path) => `/${path}`);
		const { report, stdout } = await runTidily(repoRoot, () =>
			runForReport(
				runTool,
				{
					tool,
					args: [
						"run",
						"--incremental",
						"--incrementalFile",
						MUTANTS_SEEN_FILE,
						"--tempDirName",
						MUTATION_COPIES_FOLDER,
						"--testRunner",
						"vitest",
						"--concurrency",
						"1",
						"--reporters",
						"json",
						"--mutate",
						changedLines.join(","),
						...(links.length > 0 ? ["--ignorePatterns", links.join(",")] : []),
					],
					cwd: repoRoot,
				},
				MUTATION_REPORT_FILE,
			),
		).catch((error: unknown) => {
			/** The code passed its tests, so it is not what never ends. Running this again would only take as long again. */
			if (error instanceof TimedOutError)
				throw new BrokenToolError("stryker", OUT_OF_TIME);
			throw error;
		});
		if (report === undefined && stdout.includes("No tests were executed"))
			throw new BrokenToolError("stryker", NOT_IMPORTED);
		if (report === undefined)
			throw new BrokenToolError(
				"stryker",
				`it gave no report. ${lastError(stdout)}`.trim(),
			);
		const result = readReport("stryker", report, MutationReportSchema);
		if (
			mutationThreshold === undefined ||
			mutationScore(result) >= mutationThreshold
		) {
			return { passed: true };
		}
		return {
			passed: false,
			packet: buildFailurePacket("mutation", readMutants(result)),
		};
	},
});
