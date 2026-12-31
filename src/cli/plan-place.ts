import { existsSync, readFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { readWords } from "../compiler/index.ts";
import { PLANS_FOLDER } from "../core/index.ts";

/** The plan that a name, or the path of its file, stands for. */
export const planName = (target: string): string =>
	basename(target, extname(target)).toLowerCase();

/** Where a plan is written, from the project's root. */
export const planFile = (name: string): string => `plans/${name}.md`;

/** Whether the owner approved this plan and it was cut. */
export const isCut = (repoRoot: string, name: string): boolean =>
	existsSync(join(repoRoot, PLANS_FOLDER, name));

/** Whether the plan file now says something other than the words that were approved and cut. */
export const isAmended = (repoRoot: string, name: string): boolean => {
	const file = join(repoRoot, planFile(name));
	const approved = readWords(repoRoot, name);
	return (
		approved !== "" &&
		existsSync(file) &&
		readFileSync(file, "utf8") !== approved
	);
};
