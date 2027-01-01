import { stripVTControlCharacters } from "node:util";
import { z } from "zod";
import type { FailureItem, GateAdapter } from "../core/index.ts";
import { BrokenToolError } from "../core/index.ts";
import { gateResult } from "./gate-result.ts";
import type { GateSetup } from "./gate-types.ts";

const isPattern = (text: string): boolean => {
	try {
		new RegExp(text);
		return true;
	} catch {
		return false;
	}
};

/** A check that is any program: it passes when the program ends with 0. */
export const CommandSchema = z.strictObject({
	/** The program, then its arguments. */
	run: z.tuple([z.string().min(1)], z.string()),
	/** Finds a failure in one line of output, by the groups file, line, code and message. */
	failure: z
		.string()
		.min(1)
		.refine(isPattern, "Not a regular expression")
		.optional(),
});
export type Command = z.infer<typeof CommandSchema>;

/** The most of its output, in characters, that a model is shown when no line of it is known to be a failure. */
const MOST_OUTPUT = 4000;
const WHOLE = "(project)";
/** What a shell ends with when it cannot run a program. */
const NOT_RUN = [126, 127];

const failuresIn = (
	stage: string,
	output: string,
	pattern: string | undefined,
): FailureItem[] => {
	const lines = output.split("\n");
	const found = pattern
		? lines.flatMap((line) => {
				const { groups } = new RegExp(pattern).exec(line) ?? {};
				if (!groups) return [];
				const { file, line: at, code, message } = groups;
				return [
					{
						stage,
						file: file || WHOLE,
						...(at && /^\d+$/.test(at) ? { line: Number(at) } : {}),
						code: code || "FAILED",
						message: message || line.trim(),
					},
				];
			})
		: [];
	if (found.length > 0) return found;
	const message = output.trim().slice(-MOST_OUTPUT) || "It printed nothing";
	return [{ stage, file: WHOLE, code: "FAILED", message }];
};

/** Makes a check of a program. It is told of tests whose code is not built yet, which it must not judge. */
export const commandCheck = (
	{ runTool, pendingOracles }: GateSetup,
	stage: string,
	{ run, failure }: Command,
): GateAdapter => ({
	stage,
	isWhole: true,
	async run(repoRoot) {
		const [tool, ...args] = run;
		const { exitCode, stdout } = await runTool({
			tool,
			args,
			cwd: repoRoot,
			withErrors: true,
			env: { RATCHET_PENDING_TESTS: pendingOracles.join("\n") },
		});
		if (exitCode === 0) return { passed: true };
		const output = stripVTControlCharacters(stdout);
		if (NOT_RUN.includes(exitCode))
			throw new BrokenToolError(run.join(" "), output.trim().slice(-500));
		const failures = failuresIn(stage, output, failure);
		return gateResult({ stage, tool, exitCode, failures });
	},
});
