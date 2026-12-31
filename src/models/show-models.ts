import type { ComplexityGrade, LlmClient } from "../core/index.ts";

export const showModels = async (
	models: readonly {
		readonly name: string;
		readonly starts: ComplexityGrade;
		readonly client: LlmClient;
	}[],
): Promise<{ readonly allAnswer: boolean; readonly text: string }> => {
	let allAnswer = true;
	const lines = await Promise.all(
		models.map(async (model) => {
			try {
				await model.client.complete({
					system: "Reply with a short answer.",
					user: "Can you answer?",
				});
				return `${model.name} ${model.starts} answers`;
			} catch (error) {
				allAnswer = false;
				const reason = error instanceof Error ? error.message : String(error);
				return `${model.name} ${model.starts} does not answer: ${reason}`;
			}
		}),
	);
	return { allAnswer, text: lines.join("\n") };
};
