import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { ExecutionPlan } from "../core/index.ts";
import type { PassStore } from "../execution/index.ts";
import { configText, projectKey, type RunTool } from "../gates/index.ts";
import { VERSION } from "./version.ts";

const PassesSchema = z.object({
	key: z.string(),
	slices: z.array(z.string()),
});

/** Keeps the last pass of a plan in the user's cache. A pass that cannot be read or kept only means that the checks run again. */
export const passStore = ({
	repoRoot,
	cacheFolder,
	runTool,
	plan,
	words,
	fresh,
}: {
	readonly repoRoot: string;
	readonly cacheFolder: string;
	readonly runTool: RunTool;
	readonly plan: ExecutionPlan;
	/** The approved plan in its own words, which hold its tests. */
	readonly words: string;
	/** Whether to forget what passed before. */
	readonly fresh: boolean;
}): PassStore => {
	const folder = join(cacheFolder, "passes");
	const name = createHash("sha256")
		.update(`${repoRoot}\0${plan.plan_id}`)
		.digest("hex");
	const file = join(folder, `${name}.json`);
	return {
		read: () => {
			if (fresh) return undefined;
			try {
				return PassesSchema.parse(JSON.parse(readFileSync(file, "utf8")));
			} catch {
				return undefined;
			}
		},
		write: (passes) => {
			try {
				mkdirSync(folder, { recursive: true });
				writeFileSync(file, JSON.stringify(passes));
			} catch {
				// The next run checks again.
			}
		},
		keyWithout: (paths) =>
			projectKey(
				runTool,
				repoRoot,
				{ config: configText(repoRoot), version: VERSION, plan, words },
				paths,
			),
	};
};
