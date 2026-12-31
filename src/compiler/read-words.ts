import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { plansFolder, WORDS_FILE } from "./plan-files.ts";

/** The approved plan in its own words. Empty for a plan saved without them. */
export const readWords = (repoRoot: string, planId: string): string => {
	const file = join(plansFolder(repoRoot), planId, WORDS_FILE);
	return existsSync(file) ? readFileSync(file, "utf8") : "";
};
