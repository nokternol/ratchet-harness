import { createHash } from "node:crypto";
import { lstatSync, readlinkSync, statSync } from "node:fs";
import { join } from "node:path";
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

/** Where a link leads, when git cannot read through it: to a folder, or to nothing. */
const linkTarget = (path: string): string | undefined =>
	lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() &&
	!statSync(path, { throwIfNoEntry: false })?.isFile()
		? readlinkSync(path)
		: undefined;

const contentHashes = async (
	runTool: RunTool,
	repoRoot: string,
	paths: readonly string[],
): Promise<[path: string, hash: string][]> => {
	if (paths.length === 0) return [];
	const { exitCode, stdout } = await runTool({
		tool: "git",
		args: ["hash-object", "--", ...paths],
		cwd: repoRoot,
	});
	if (exitCode !== 0) {
		throw new BrokenToolError("git", "it could not hash the files");
	}
	const hashes = stdout.trim().split("\n");
	return paths.map((path, index) => [path, hashes[index] ?? "deleted"]);
};

export const projectKey = async (
	runTool: RunTool,
	repoRoot: string,
	settings: unknown,
	/** Files that decide nothing. */
	leaveOut: readonly string[] = [],
): Promise<string> => {
	const result = await runTool({
		tool: "git",
		args: ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
		cwd: repoRoot,
	});
	if (result.exitCode !== 0) {
		throw new BrokenToolError("git", "it could not list the files");
	}
	const counts = (path: string) => path !== "" && !leaveOut.includes(path);
	const paths = result.stdout.split("\0").filter(counts).sort();
	const deletedResult = await runTool({
		tool: "git",
		args: ["ls-files", "--deleted", "-z"],
		cwd: repoRoot,
	});
	if (deletedResult.exitCode !== 0) {
		throw new BrokenToolError("git", "it could not list the files");
	}
	const deleted = new Set(deletedResult.stdout.split("\0").filter(counts));
	const hash = createHash("sha256").update(stable(settings));
	for (const path of deleted) hash.update(path).update("\0deleted\0");
	const presentPaths: string[] = [];
	for (const path of paths) {
		if (deleted.has(path)) continue;
		const target = linkTarget(join(repoRoot, path));
		if (target === undefined) presentPaths.push(path);
		else hash.update(path).update("\0link\0").update(target).update("\0");
	}
	for (const [path, content] of await contentHashes(
		runTool,
		repoRoot,
		presentPaths,
	)) {
		hash.update(path).update("\0").update(content).update("\0");
	}
	return hash.digest("hex");
};
