import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { cutPlan } from "../../src/compiler/cut-plan.ts";
import { CUT_PROMPT } from "../../src/compiler/cut-prompt.ts";
import { aDraft } from "../support/a-draft.ts";
import { aModel } from "../support/a-model.ts";

const receipt = "- **[Data]:** Chose **a cookie** over **a token**";
const reply = JSON.stringify({
	plan_id: "accounts",
	slices: [aDraft({ id: "logout", needs: ["login"] }), aDraft({ id: "login" })],
});
const cut = (model = aModel(reply)) =>
	cutPlan({
		model,
		plan: "Add a login page",
		receipt,
		repoFiles: ["src/app.ts", "README.md"],
		maxRetries: 0,
	});
const cutWell = async () => {
	const result = await cut();
	if (!result.ok) throw new Error(result.problem);
	return result.value;
};

it("keeps the plan's name", async () => {
	expect((await cutWell()).plan_id).toBe("accounts");
});

it("puts the slices in the order they run", async () => {
	expect((await cutWell()).execution_order).toEqual(["login", "logout"]);
});

it("grades each slice", async () => {
	expect((await cutWell()).slices.map(({ complexity }) => complexity)).toEqual([
		"T1_MECHANICAL",
		"T1_MECHANICAL",
	]);
});

it("holds the hash of the receipt, word for word", async () => {
	expect((await cutWell()).receipt_sha256).toBe(
		createHash("sha256").update(receipt).digest("hex"),
	);
});

it("asks once, for JSON", async () => {
	const model = aModel(reply);
	await cut(model);
	expect(model.asked).toEqual([
		{ system: CUT_PROMPT, user: expect.any(String), jsonMode: true },
	]);
});

it.each([
	["the plan", "Add a login page"],
	["the receipt", receipt],
	["each file in the repo", "src/app.ts\nREADME.md"],
])("shows the model %s", async (_, text) => {
	const model = aModel(reply);
	await cut(model);
	expect(model.asked[0]?.user).toContain(text);
});

it("speaks of no failure the first time it asks", async () => {
	const model = aModel(reply);
	await cut(model);
	expect(model.asked[0]?.user).not.toContain("failed");
});
