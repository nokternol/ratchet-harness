import {
	BrokenToolError,
	isOffLimits,
	type RunTool,
	type ToolCommand,
} from "../core/index.ts";

/** One line of the repo. */
export interface FoundLine {
	readonly path: string;
	readonly line: number;
	readonly text: string;
}

/** Enough for any name worth finding, and not for a word that is on every line of a huge project. */
const MOST_OUTPUT = 20_000_000;
const RECORD = /^([^\0]+)\0(\d+)\0(.*)$/;

/** Where this user keeps their git settings, when it is not the usual place. Without it, git forgets what they told it to ignore. */
const settings = (): Record<string, string> => {
	const { XDG_CONFIG_HOME: folder } = process.env;
	return folder ? { XDG_CONFIG_HOME: folder } : {};
};

const git = (
	runTool: RunTool,
	cwd: string,
	args: readonly string[],
	more: Partial<ToolCommand> = {},
) => runTool({ tool: "git", args, cwd, env: settings(), ...more });

const pathsIn = (stdout: string): string[] =>
	stdout.split("\0").filter(Boolean);

const list = async (
	runTool: RunTool,
	repoRoot: string,
	which: readonly string[],
): Promise<readonly string[]> => {
	const args = ["ls-files", "-z", ...which];
	const { exitCode, stdout } = await git(runTool, repoRoot, args);
	if (exitCode !== 0)
		throw new BrokenToolError("git", "it could not list the files");
	return pathsIn(stdout);
};

/** Every file git does not ignore, those deleted since they were tracked among them. */
export const repoFiles = (runTool: RunTool, repoRoot: string) =>
	list(runTool, repoRoot, ["--cached", "--others", "--exclude-standard"]);

/** The files that git tracks and that are gone. */
export const deletedFiles = (runTool: RunTool, repoRoot: string) =>
	list(runTool, repoRoot, ["--deleted"]);

/** A hash of what each file holds, by path. */
export const contentHashes = async (
	runTool: RunTool,
	repoRoot: string,
	paths: readonly string[],
): Promise<ReadonlyMap<string, string>> => {
	if (paths.length === 0) return new Map();
	const args = ["hash-object", "--", ...paths];
	const { exitCode, stdout } = await git(runTool, repoRoot, args);
	const hashes = stdout.trim().split("\n");
	if (exitCode !== 0 || hashes.length !== paths.length)
		throw new BrokenToolError("git", "it could not hash the files");
	return new Map(paths.map((path, at) => [path, hashes[at] ?? ""]));
};

/** Every line that holds these exact words, in any file that git does not ignore. */
export const findLines = async (
	runTool: RunTool,
	repoRoot: string,
	words: string,
	{ wholeWord = false }: { readonly wholeWord?: boolean } = {},
): Promise<readonly FoundLine[]> => {
	const { exitCode, stdout } = await git(
		runTool,
		repoRoot,
		[
			...["grep", "-n", "-z", "-F", "-I", "--untracked", "--no-color"],
			...(wholeWord ? ["-w"] : []),
			...["-e", words],
		],
		{ mostOutput: MOST_OUTPUT },
	);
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

/** The full name of a commit, if there is one that goes by this name. */
export const commitNamed = async (
	runTool: RunTool,
	repoRoot: string,
	name = "HEAD",
): Promise<string | undefined> => {
	const { exitCode, stdout } = await git(runTool, repoRoot, [
		...["rev-parse", "--verify", "--quiet", "--end-of-options"],
		`${name}^{commit}`,
	]);
	return exitCode === 0 ? stdout.trim() : undefined;
};

/** What a file held at a commit, if it was there. */
export const textAt = async (
	runTool: RunTool,
	repoRoot: string,
	commit: string,
	path: string,
): Promise<string | undefined> => {
	const held = await git(runTool, repoRoot, [
		...["ls-tree", "--name-only", commit, "--", path],
	]);
	if (held.exitCode !== 0) throw new Error(`git could not look for ${path}`);
	if (held.stdout === "") return undefined;
	const { exitCode, stdout } = await git(runTool, repoRoot, [
		...["show", `${commit}:./${path}`],
	]);
	if (exitCode !== 0) throw new Error(`git could not read the earlier ${path}`);
	return stdout;
};

/** The files that differ from a commit. Nothing, when this copy does not have it. */
export const changedSince = async (
	runTool: RunTool,
	repoRoot: string,
	commit: string,
): Promise<readonly string[] | undefined> => {
	const { exitCode, stdout } = await git(runTool, repoRoot, [
		...["diff", "--name-only", "--no-renames", "-z"],
		...["--end-of-options", commit, "--"],
	]);
	return exitCode === 0 ? pathsIn(stdout) : undefined;
};

/** Makes a folder a repo. */
export const startRepo = async (
	runTool: RunTool,
	folder: string,
): Promise<void> => {
	const { exitCode } = await git(runTool, folder, ["init", "-q"]);
	if (exitCode !== 0)
		throw new BrokenToolError("git", "it could not start a repo");
};
