import { createHash } from "node:crypto";
import { BrokenToolError } from "./broken-tool.ts";
import type { RunTool } from "./gate-types.ts";

const stable = (value: unknown): string => {
	if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
	if (value !== null && typeof value === "object") {
		return `{${Object.entries(value)
			.sort(([left], [right]) => left.localeCompare(right))
			.map(([key, entry]) => `${JSON.stringify(key)}:${stable(entry)}`)
			.join(",")}}`;
	}
	return JSON.stringify(value) ?? "undefined";
};

export const projectKey = async (
	runTool: RunTool,
	repoRoot: string,
	settings: unknown,
): Promise<string> => {
	const result = await runTool({
		tool: "git",
		args: ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
		cwd: repoRoot,
	});
	if (result.exitCode !== 0) {
		throw new BrokenToolError("git", "it could not list the files");
	}
	const paths = result.stdout.split("\0").filter(Boolean).sort();
	const deletedResult = await runTool({
		tool: "git",
		args: ["ls-files", "--deleted", "-z"],
		cwd: repoRoot,
	});
	if (deletedResult.exitCode !== 0) {
		throw new BrokenToolError("git", "it could not list the files");
	}
	const deleted = new Set(deletedResult.stdout.split("\0").filter(Boolean));
	const presentPaths = paths.filter((path) => !deleted.has(path));
	const hash = createHash("sha256").update(stable(settings));
	for (const path of deleted) hash.update(path).update("\0deleted\0");
	if (presentPaths.length > 0) {
		const files = await runTool({
			tool: "git",
			args: ["hash-object", "--", ...presentPaths],
			cwd: repoRoot,
		});
		const fileHashes = files.stdout.trim().split("\n");
		for (const [index, path] of presentPaths.entries()) {
			hash.update(path).update("\0");
			if (files.exitCode !== 0) {
				throw new BrokenToolError("git", "it could not hash the files");
			} else hash.update(fileHashes[index] ?? "deleted");
			hash.update("\0");
		}
	}
	return hash.digest("hex");
};
