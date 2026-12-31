import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";
import type { SliceDraft } from "./slice-draft.ts";
export const unknownNeeds = (slices: readonly SliceDraft[]): PlanProblem[] => {
	const ids = new Set(slices.map(({ id }) => id));
	return slices.flatMap(({ id, depends_on }) =>
		depends_on
			.filter((n) => !ids.has(n))
			.map((needs) => ({
				kind: PlanProblemKind.unknownDependency,
				slice: id,
				needs,
			})),
	);
};
