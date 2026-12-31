import { expect, it } from "vitest";
import { reviewersFor } from "../../src/cli/reviewer.ts";
import type { UserModel } from "../../src/models/index.ts";

const aModel = (
	name: string,
	via: UserModel["via"],
	starts: UserModel["starts"] = "T3_ARCHITECTURAL",
): UserModel => ({ name, via, starts, client: { complete: async () => name } });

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
