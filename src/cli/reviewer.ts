import { modelsFor, type UserModel } from "../models/index.ts";

interface Reviewer {
	readonly model: UserModel;
	/** What the agent and the owner are told it is. */
	readonly by: string;
}

/** Who may review a plan, in the order to ask them: other companies than the agent at work first, then its own, which starts afresh. The strongest comes first in each. */
export const reviewersFor = (
	models: readonly UserModel[],
	env: Readonly<Record<string, string | undefined>>,
): Reviewer[] => {
	/** Claude Code sets this for every command it runs. */
	const working = env.CLAUDECODE ? "claude" : undefined;
	const able = modelsFor(models, "T3_ARCHITECTURAL").toReversed();
	return [
		...able
			.filter(({ via }) => via !== working)
			.map((model) => ({ model, by: model.name })),
		...able
			.filter(({ via }) => via === working)
			.map((model) => ({ model, by: `${model.name}, started afresh,` })),
	];
};
