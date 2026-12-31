import { modelsFor, type UserModel } from "../models/index.ts";

/** What each agent sets for every command it runs. One started inside Claude Code has both marks, so Claude's is looked for last. */
const MARKS = [
	["CODEX_THREAD_ID", "codex"],
	["ANTIGRAVITY_AGENT", "agy"],
	["CLAUDECODE", "claude"],
] as const;

type Env = Readonly<Record<string, string | undefined>>;

/** The company whose agent runs this command, if it is one that is known. */
export const companyAtWork = (env: Env): UserModel["via"] | undefined =>
	MARKS.find(([mark]) => env[mark])?.[1];

interface Reviewer {
	readonly model: UserModel;
	/** What the agent and the owner are told it is. */
	readonly by: string;
}

/** Who may review a plan, in the order to ask them: other companies than the agent at work first, then its own, which starts afresh. The strongest comes first in each. */
export const reviewersFor = (
	models: readonly UserModel[],
	env: Env,
): Reviewer[] => {
	const working = companyAtWork(env);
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
