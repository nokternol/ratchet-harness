import { type ComplexityGrade, ComplexityGradeSchema } from "../core/index.ts";

const grades = ComplexityGradeSchema.options;

export const modelsFor = <M extends { readonly starts: ComplexityGrade }>(
	models: readonly M[],
	grade: ComplexityGrade,
): M[] => {
	const minimum = grades.indexOf(ComplexityGradeSchema.parse(grade));
	return models.filter((model) => grades.indexOf(model.starts) >= minimum);
};
