import {
	type GateAdapter,
	type GateStage,
	GateStageSchema,
	type LanguagePack,
} from "../core/index.ts";
import type { GateResult } from "./gate-types.ts";

const Stage = GateStageSchema.enum;
/** The slow ones come after a project's own checks. */
const LAST: readonly GateStage[] = [Stage.mutation, Stage.security];

/** Runs the wanted gates in order, then a project's own checks before the slow ones. Stops at the first that fails. */
export const runGates = async ({
	gates,
	checks = [],
	wanted,
	repoRoot,
	oraclePaths,
}: {
	readonly gates: LanguagePack["gates"];
	readonly checks?: readonly GateAdapter[] | undefined;
	readonly wanted: readonly GateStage[];
	readonly repoRoot: string;
	readonly oraclePaths: string[];
}): Promise<GateResult> => {
	const stages = GateStageSchema.options.filter((one) => wanted.includes(one));
	const missing = stages.filter((stage) => !gates[stage]);
	if (missing.length > 0)
		throw new Error(`the pack has no gate for: ${missing.join(", ")}`);

	const isLast = (stage: GateStage) => LAST.includes(stage);
	const inOrder = [
		...stages.filter((stage) => !isLast(stage)).map((stage) => gates[stage]),
		...checks,
		...stages.filter(isLast).map((stage) => gates[stage]),
	];
	for (const gate of inOrder) {
		const result = await gate?.run(repoRoot, oraclePaths);
		if (result?.passed === false) return result;
	}
	return { passed: true };
};
