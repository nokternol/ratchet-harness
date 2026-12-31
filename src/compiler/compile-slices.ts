import { z } from "zod";
import type { CompiledSlice, ExecutionPlan } from "../core/index.ts";
import { draftProblems } from "./draft-problems.ts";
import { gradeComplexity } from "./grade-complexity.ts";
import { harnessFor } from "./grade-rules.ts";
import { PlanProblemKind, type PlanResult } from "./plan-problem.ts";
import { runOrder } from "./run-order.ts";
import { type SliceDraft, SliceDraftSchema } from "./slice-draft.ts";

const compiled = (draft: SliceDraft): CompiledSlice => {
	const complexity = gradeComplexity(draft.signals);
	return {
		...draft,
		complexity,
		harness: harnessFor(complexity, draft.harness),
	};
};

export const compileSlices = (
	drafts: unknown,
): PlanResult<Pick<ExecutionPlan, "execution_order" | "slices">> => {
	const read = z.array(SliceDraftSchema).min(1).safeParse(drafts);
	if (!read.success)
		return {
			ok: false,
			problems: read.error.issues.map((i) => ({
				kind: PlanProblemKind.unreadable,
				where: i.path.join("."),
				message: i.message,
			})),
		};
	const problems = draftProblems(read.data);
	if (problems.length > 0) return { ok: false, problems };
	return {
		ok: true,
		value: {
			execution_order: runOrder(read.data),
			slices: read.data.map(compiled),
		},
	};
};
