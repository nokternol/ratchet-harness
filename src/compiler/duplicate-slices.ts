import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";
import type { SliceDraft } from "./slice-draft.ts";
export const duplicateSlices = (
	slices: readonly SliceDraft[],
): PlanProblem[] => {
	const ids = slices.map(({ id }) => id);
	return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map(
		(slice) => ({ kind: PlanProblemKind.duplicateSlice, slice }),
	);
};
