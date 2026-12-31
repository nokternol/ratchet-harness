import type { RunTool } from "./gate-types.ts";

/** Every file git does not ignore. */
export const repoFiles = async (
	runTool: RunTool,
	repoRoot: string,
): Promise<readonly string[]> => {
	const { exitCode, stdout } = await runTool({
		tool: "git",
		args: ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
		cwd: repoRoot,
	});
	if (exitCode !== 0) throw new Error("git could not list the repo's files");
	return stdout.split("\0").filter(Boolean);
};
