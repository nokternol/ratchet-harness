import { z } from "zod";
import type { LlmClient } from "../core/index.ts";
import { failedModel } from "./failed-model.ts";
import type { OpenAiEntry } from "./model-types.ts";

/** The longest answer, thinking included. A small model may otherwise never stop. */
const MOST_TOKENS = 8192;

const choice = z.discriminatedUnion("finish_reason", [
	z.object({
		finish_reason: z.literal("stop"),
		message: z.object({ content: z.string().regex(/\S/, "Empty answer") }),
	}),
	z.object({
		finish_reason: z.literal("length"),
		message: z.object({ content: z.string().nullish() }),
	}),
]);
const answer = z.object({ choices: z.tuple([choice], choice) });

export const openAiModel = (
	entry: OpenAiEntry,
	options: {
		readonly env: Readonly<Record<string, string | undefined>>;
		readonly timeoutMs: number;
	},
): LlmClient => {
	const key = entry.key_env ? options.env[entry.key_env] : undefined;
	if (entry.key_env && !key) {
		throw new Error(`${entry.name} requires ${entry.key_env}`);
	}
	const url = `${entry.url.replace(/\/$/, "")}/chat/completions`;

	return {
		async complete({ system, user, jsonMode }) {
			try {
				const response = await fetch(url, {
					method: "POST",
					signal: AbortSignal.timeout(options.timeoutMs),
					headers: {
						"Content-Type": "application/json",
						...(key && { Authorization: `Bearer ${key}` }),
					},
					body: JSON.stringify({
						model: entry.model,
						temperature: 0,
						max_tokens: MOST_TOKENS,
						...entry.settings,
						messages: [
							{ role: "system", content: system },
							{ role: "user", content: user },
						],
						...(jsonMode && { response_format: { type: "json_object" } }),
					}),
				});
				if (!response.ok)
					throw new Error(`HTTP ${response.status}: ${await response.text()}`);
				const [first] = answer.parse(await response.json()).choices;
				return {
					text: first.message.content ?? "",
					...(first.finish_reason === "length" && { isCut: true }),
				};
			} catch (cause) {
				throw failedModel(entry.name, cause);
			}
		},
	};
};
