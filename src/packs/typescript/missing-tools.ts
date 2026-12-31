import { existsSync } from "node:fs";
import { join } from "node:path";
import type { GateStage } from "../../core/index.ts";
import { findStryker } from "./find-stryker.ts";
import { findImportRules } from "./import-rules.ts";

const isInstalled = (repoRoot: string, tool: string): boolean =>
	existsSync(join(repoRoot, "node_modules/.bin", tool));

const FINDERS: Partial<
	Record<GateStage, readonly [string, (repoRoot: string) => boolean]>
> = {
	build: ["tsc", (root) => isInstalled(root, "tsc")],
	lint: [
		"biome, and depcruise when there are import rules",
		(root) =>
			isInstalled(root, "biome") &&
			(!findImportRules(root) || isInstalled(root, "depcruise")),
	],
	test: ["vitest", (root) => isInstalled(root, "vitest")],
	mutation: [
		"stryker with vitest",
		(root) => findStryker(root) !== undefined && isInstalled(root, "vitest"),
	],
};

/** The tools that these checks need and cannot find. */
export const missingTools = (
	repoRoot: string,
	stages: readonly GateStage[],
): string[] =>
	stages.flatMap((stage) => {
		const [tool, isThere] = FINDERS[stage] ?? [];
		return tool && !isThere?.(repoRoot)
			? [`${tool}, for the ${stage} check`]
			: [];
	});
