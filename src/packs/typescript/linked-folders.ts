import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Stryker never copies these. */
const NOT_COPIED: ReadonlySet<string> = new Set([".git", "node_modules"]);

/** Every link to a folder, by its path from the top of the project. */
export const linkedFolders = (repoRoot: string, folder = ""): string[] =>
	readdirSync(join(repoRoot, folder), { withFileTypes: true }).flatMap(
		(entry) => {
			if (NOT_COPIED.has(entry.name)) return [];
			const path = join(folder, entry.name);
			if (entry.isDirectory()) return linkedFolders(repoRoot, path);
			const leadsToFolder =
				entry.isSymbolicLink() &&
				statSync(join(repoRoot, path), {
					throwIfNoEntry: false,
				})?.isDirectory();
			return leadsToFolder ? [path] : [];
		},
	);
