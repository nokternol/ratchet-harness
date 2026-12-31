import type { ComplexityGrade, LlmClient } from "../core/index.ts";
import { installedModels } from "./installed-models.ts";
import { makeModel } from "./make-model.ts";
import type { ModelEntry } from "./model-types.ts";
import { readModelList } from "./read-model-list.ts";

export interface UserModel {
	readonly name: string;
	/** The hardest grade it may start. */
	readonly starts: ComplexityGrade;
	/** What it is reached through, which also tells one company from another. */
	readonly via: ModelEntry["via"];
	readonly client: LlmClient;
}

/** The user's models, cheapest first: those in their list or, with no list, the commands that are installed. */
export const userModels = ({
	listPath,
	env,
	timeoutMs,
}: {
	readonly listPath: string;
	readonly env: Readonly<Record<string, string | undefined>>;
	readonly timeoutMs: number;
}): UserModel[] => {
	const entries = readModelList(listPath) ?? installedModels(env.PATH ?? "");
	if (entries.length === 0)
		throw new Error(`no model is installed: list yours in ${listPath}`);
	return entries.map((entry) => ({
		name: entry.name,
		starts: entry.starts,
		via: entry.via,
		client: {
			...makeModel(entry, { env, timeoutMs }),
			...(entry.advice && { advice: entry.advice }),
		},
	}));
};
