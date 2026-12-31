import type { LlmClient } from "../core/index.ts";
import { modelsFor } from "./models-for.ts";
import type { UserModel } from "./user-models.ts";

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

/** The strongest model that answers. When one cannot, such as when its allowance is spent, the next that may start the hardest work is asked. */
export const strongestOf = (models: readonly UserModel[]): LlmClient => {
	const able = modelsFor(models, "T3_ARCHITECTURAL");
	const inTurn = (able.length > 0 ? able : models.slice(-1)).toReversed();
	if (inTurn.length === 0) throw new Error("no model is listed");
	return {
		async complete(request) {
			const problems: string[] = [];
			for (const { client } of inTurn)
				try {
					return await client.complete(request);
				} catch (error) {
					problems.push(messageOf(error));
				}
			throw new Error(problems.join("\n"));
		},
	};
};
