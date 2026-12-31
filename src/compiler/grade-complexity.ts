import {
	type CompiledSlice,
	type ComplexityGrade,
	ComplexityGradeSchema,
} from "../core/index.ts";

const Grade = ComplexityGradeSchema.enum;

export const gradeComplexity = (
	signals: CompiledSlice["signals"],
): ComplexityGrade => {
	if (signals.harm_past_checks !== null) return Grade.T3_ARCHITECTURAL;
	return signals.touches_external_io || signals.estimated_file_count > 1
		? Grade.T2_INTEGRATION
		: Grade.T1_MECHANICAL;
};
