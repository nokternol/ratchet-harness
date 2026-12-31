import type { CompiledSlice } from "../core/index.ts";
import { gradeComplexity } from "./grade-complexity.ts";
import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";
export const wrongGrades = (slices: readonly CompiledSlice[]): PlanProblem[] =>
	slices.flatMap(({ id, complexity, signals }) => {
		const expected = gradeComplexity(signals);
		return complexity === expected
			? []
			: [
					{
						kind: PlanProblemKind.wrongGrade,
						slice: id,
						stored: complexity,
						expected,
					},
				];
	});
