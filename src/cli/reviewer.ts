import { modelsFor, type UserModel } from "../models/index.ts";

/** The strongest model from another company than the agent at work, if the user has one. */
export const outsideReviewer = (
	models: readonly UserModel[],
	env: Readonly<Record<string, string | undefined>>,
): UserModel | undefined => {
	/** Claude Code sets this for every command it runs. */
	const working = env.CLAUDECODE ? "claude" : undefined;
	return modelsFor(models, "T3_ARCHITECTURAL").findLast(
		({ via }) => via !== working,
	);
};
