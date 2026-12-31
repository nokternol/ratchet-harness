import { duplicateSlices } from "./duplicate-slices.ts";
import { findCycle } from "./find-cycle.ts";
import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";
import type { SliceDraft } from "./slice-draft.ts";
import { unknownNeeds } from "./unknown-needs.ts";
import { unsafePaths } from "./unsafe-paths.ts";
import { vagueFiles } from "./vague-files.ts";
import { writableOracles } from "./writable-oracles.ts";
export const draftProblems = (slices: readonly SliceDraft[]): PlanProblem[] => {
	const ring = findCycle(slices);
	return [
		...duplicateSlices(slices),
		...unknownNeeds(slices),
		...unsafePaths(slices),
		...writableOracles(slices),
		...vagueFiles(slices),
		...(ring === undefined
			? []
			: [{ kind: PlanProblemKind.cycle, path: ring }]),
	];
};
