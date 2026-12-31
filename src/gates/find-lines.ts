import { isOffLimits } from "../core/index.ts";
import type { RunTool } from "./gate-types.ts";
import { gitSettings } from "./repo-files.ts";

/** One line of the repo. */
export interface FoundLine {
	readonly path: string;
	readonly line: number;
	readonly text: string;
}

/** Enough for any name worth finding, and not for a word that is on every line of a huge project. */
const MOST_OUTPUT = 20_000_000;

const RECORD = /^([^\0]+)\0(\d+)\0(.*)$/;

/** Every line that holds these exact words, in any file that git does not ignore. */
export const findLines = async (
	runTool: RunTool,
	repoRoot: string,
	words: string,
	{ wholeWord = false }: { readonly wholeWord?: boolean } = {},
): Promise<readonly FoundLine[]> => {
	const { exitCode, stdout } = await runTool({
		tool: "git",
		args: [
			...["grep", "-n", "-z", "-F", "-I", "--untracked", "--no-color"],
			...(wholeWord ? ["-w"] : []),
			...["-e", words],
		],
		cwd: repoRoot,
		mostOutput: MOST_OUTPUT,
		env: gitSettings(),
	});
	/** 1 is git's way to say that nothing was found. */
	if (exitCode !== 0 && exitCode !== 1)
		throw new Error("git could not search the project");
	return stdout.split("\n").flatMap((record) => {
		const [, path = "", line, text = ""] = RECORD.exec(record) ?? [];
		return line && !isOffLimits(path)
			? [{ path, line: Number(line), text: text.trimEnd() }]
			: [];
	});
};
