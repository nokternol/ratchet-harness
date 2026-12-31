import type { LlmClient } from "../core/index.ts";
import { toolRunner } from "../gates/index.ts";
import { agyModel } from "./agy-model.ts";
import { claudeModel } from "./claude-model.ts";
import { codexModel } from "./codex-model.ts";
import type { ModelEntry } from "./model-types.ts";
import { openAiModel } from "./openai-model.ts";

type Settings = Parameters<typeof openAiModel>[1];

/** Joins an entry in the user's list to the way it is reached. */
export const makeModel = (entry: ModelEntry, settings: Settings): LlmClient => {
	const runTool = toolRunner(settings.timeoutMs);
	switch (entry.via) {
		case "openai":
			return openAiModel(entry, settings);
		case "claude":
			return claudeModel(entry, runTool);
		case "codex":
			return codexModel(entry, runTool);
		case "agy":
			return agyModel(entry, runTool);
	}
};
