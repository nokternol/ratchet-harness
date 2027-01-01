import { join } from "node:path";
import { textIn } from "../disk/index.ts";
import { plansFolder, WORDS_FILE } from "./plan-files.ts";

/** The approved plan in its own words. Empty for a plan saved without them. */
export const readWords = (repoRoot: string, planId: string): string =>
	textIn(join(plansFolder(repoRoot), planId, WORDS_FILE)) ?? "";
