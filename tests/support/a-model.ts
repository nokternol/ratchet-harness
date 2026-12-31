import type { LlmClient } from "../../src/core/contracts.ts";

/** A stand-in model that gives these replies in turn, and remembers what it was asked. Asking for more is an error. */
export const aModel = (...replies: readonly string[]) => {
	const asked: Parameters<LlmClient["complete"]>[0][] = [];
	const complete: LlmClient["complete"] = async (request) => {
		const reply = replies[asked.length];
		asked.push(request);
		if (reply === undefined) throw new Error("The model has no more replies");
		return reply;
	};
	return { complete, asked };
};
