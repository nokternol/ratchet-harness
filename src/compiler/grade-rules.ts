import {
	type CompiledSlice,
	type ComplexityGrade,
	ComplexityGradeSchema,
	type GateStage,
	GateStageSchema,
} from "../core/index.ts";
import type { SliceDraft } from "./slice-draft.ts";

const Grade = ComplexityGradeSchema.enum;
const Stage = GateStageSchema.enum;

/** The least that work of each grade is held to. */
const LEAST: Record<
	ComplexityGrade,
	{
		readonly gates: readonly GateStage[];
		readonly tries: number;
		readonly mutationScore: number;
	}
> = {
	[Grade.T1_MECHANICAL]: {
		gates: [Stage.build, Stage.lint, Stage.test],
		tries: 3,
		mutationScore: 75,
	},
	[Grade.T2_INTEGRATION]: {
		gates: [Stage.build, Stage.lint, Stage.test],
		tries: 5,
		mutationScore: 75,
	},
	[Grade.T3_ARCHITECTURAL]: {
		gates: [Stage.build, Stage.lint, Stage.test, Stage.mutation],
		tries: 5,
		mutationScore: 85,
	},
};

/** What the slice is held to: its grade's least, and any gate its author added. */
export const harnessFor = (
	grade: ComplexityGrade,
	harness: SliceDraft["harness"],
): CompiledSlice["harness"] => {
	const { gates: least, tries, mutationScore } = LEAST[grade];
	const named = new Set([...least, ...harness.gates]);
	const gates = GateStageSchema.options.filter((stage) => named.has(stage));
	return {
		...harness,
		gates,
		max_ratchet_iterations: tries,
		...(named.has(Stage.mutation) ? { mutation_threshold: mutationScore } : {}),
	};
};
