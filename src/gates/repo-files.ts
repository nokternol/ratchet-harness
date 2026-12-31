import type { RunTool } from "./gate-types.ts";

/** Where this user keeps their git settings, when it is not the usual place. Without it, git forgets what they told it to ignore. */
export const gitSettings = (): Record<string, string> => {
	const { XDG_CONFIG_HOME: folder } = process.env;
	return folder ? { XDG_CONFIG_HOME: folder } : {};
};

/** Every file git does not ignore. */
export const repoFiles = async (
	runTool: RunTool,
	repoRoot: string,
): Promise<readonly string[]> => {
	const { exitCode, stdout } = await runTool({
		tool: "git",
		args: ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
		cwd: repoRoot,
		env: gitSettings(),
	});
	if (exitCode !== 0) throw new Error("git could not list the repo's files");
	return stdout.split("\0").filter(Boolean);
};
