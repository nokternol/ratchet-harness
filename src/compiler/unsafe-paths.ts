import { isExactFile, isInsideRepo } from "../core/index.ts";
import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";
import type { SliceDraft } from "./slice-draft.ts";
export const unsafePaths = (slices: readonly SliceDraft[]): PlanProblem[] =>
	slices.flatMap(({ id, harness }) =>
		[
			...harness.allowed_write_globs.filter((p) => !isInsideRepo(p)),
			...harness.readonly_oracle_paths.filter(
				(p) => !(isInsideRepo(p) && isExactFile(p)),
			),
		].map((path) => ({ kind: PlanProblemKind.unsafePath, slice: id, path })),
	);
