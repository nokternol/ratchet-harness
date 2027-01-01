import { expect, it } from "vitest";
import { reviewersFor } from "../../src/cli/reviewer.ts";
import type { UserModel } from "../../src/models/index.ts";

const aModel = (
	name: string,
	via: UserModel["via"],
	starts: UserModel["starts"] = "T3_ARCHITECTURAL",
): UserModel => ({
	name,
	via,
	starts,
	client: { complete: async () => ({ text: name }) },
});

const middle = aModel("middle", "codex", "T2_INTEGRATION");
const google = aModel("google", "agy");
const openAi = aModel("openAi", "codex");
const claude = aModel("claude", "claude");

it.each([
	{
		has: "three companies",
		models: [middle, google, openAi, claude],
		order: ["openAi", "google", "claude, started afresh,"],
	},
	{
		has: "only the company at work",
		models: [claude],
		order: ["claude, started afresh,"],
	},
	{ has: "no model for the hardest work", models: [middle], order: [] },
])("with $has, asks $order in turn", ({ models, order }) => {
	const reviewers = reviewersFor(models, { CLAUDECODE: "1" });
	expect(reviewers.map(({ by }) => by)).toEqual(order);
});

it.each([
	[{ CLAUDECODE: "1" }, ["openAi", "google", "claude, started afresh,"]],
	[{ CODEX_THREAD_ID: "a" }, ["claude", "google", "openAi, started afresh,"]],
	[{ ANTIGRAVITY_AGENT: "1" }, ["claude", "openAi", "google, started afresh,"]],
	[
		{ CLAUDECODE: "1", CODEX_THREAD_ID: "a" },
		["claude", "google", "openAi, started afresh,"],
	],
	[{}, ["claude", "openAi", "google"]],
])("for an agent that sets %j, asks %j in turn", (env, order) => {
	const reviewers = reviewersFor([google, openAi, claude], env);
	expect(reviewers.map(({ by }) => by)).toEqual(order);
});
