import { createHash } from "node:crypto";
import { lstatSync, readlinkSync, statSync } from "node:fs";
import { join } from "node:path";
import type { RunTool } from "../core/index.ts";
import { contentHashes, deletedFiles, repoFiles } from "../git/index.ts";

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

export const projectKey = async (
	runTool: RunTool,
	repoRoot: string,
	settings: unknown,
	/** Files that decide nothing. */
	leaveOut: readonly string[] = [],
): Promise<string> => {
	const counts = (path: string) => !leaveOut.includes(path);
	const paths = [...(await repoFiles(runTool, repoRoot))].filter(counts).sort();
	const gone = await deletedFiles(runTool, repoRoot);
	const deleted = new Set(gone.filter(counts));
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
