import { ComplexityGradeSchema, isExactFile } from "../core/index.ts";
import { gradeComplexity } from "./grade-complexity.ts";
import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";
import type { SliceDraft } from "./slice-draft.ts";

export const vagueFiles = (slices: readonly SliceDraft[]): PlanProblem[] =>
	slices.flatMap(({ id, signals, harness }) => {
		const writes = harness.allowed_write_globs;
		const isPlainWork =
			gradeComplexity(signals) === ComplexityGradeSchema.enum.T1_MECHANICAL;
		return !isPlainWork || (writes.length === 1 && writes.every(isExactFile))
			? []
			: [{ kind: PlanProblemKind.vagueFile, slice: id, writes }];
	});
