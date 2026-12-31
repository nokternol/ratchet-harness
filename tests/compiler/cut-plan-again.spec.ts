import { expect, it } from "vitest";
import { cutPlan } from "../../src/compiler/cut-plan.ts";
import { aDraft } from "../support/a-draft.ts";
import { aModel } from "../support/a-model.ts";

const reply = (...slices: readonly unknown[]) =>
	JSON.stringify({ plan_id: "accounts", slices });
const good = reply(aDraft({ id: "login" }));
const lost = reply(aDraft({ id: "login", needs: ["ghost"] }));
const ring = reply(
	aDraft({ id: "login", needs: ["logout"] }),
	aDraft({ id: "logout", needs: ["login"] }),
);
const cut = (model: ReturnType<typeof aModel>, maxRetries = 2) =>
	cutPlan({
		model,
		plan: "Add a login page",
		receipt: "the receipt",
		repoFiles: [],
		maxRetries,
	});

it.each([
	["cannot be read", "Here are the slices"],
	["has no slices", reply()],
	["needs a slice that is not there", lost],
	["goes round in a circle", ring],
	["has a name that is not plain", good.replace("accounts", "../accounts")],
])("asks again when the plan %s", async (_, bad) => {
	expect(await cut(aModel(bad, good))).toMatchObject({ ok: true });
});

it.each([
	["the fault", "ghost"],
	["the kind of fault", "UNKNOWN_DEPENDENCY"],
	["the slices that had it", lost],
	["the plan", "Add a login page"],
])("tells the model %s when it asks again", async (_, text) => {
	const model = aModel(lost, good);
	await cut(model);
	expect(model.asked[1]?.user).toContain(text);
});

it("gives up after the retries allowed, with the last fault", async () => {
	expect(await cut(aModel(ring, ring, lost), 2)).toEqual({
		ok: false,
		problem: expect.stringContaining("ghost"),
	});
});

it("asks again when the caller finds a fault in the slices", async () => {
	const model = aModel(good, good);
	const faults = [["tests/x.spec.ts has no slice"], []];
	await cutPlan({
		model,
		plan: "Add a login page",
		receipt: "the receipt",
		repoFiles: [],
		maxRetries: 2,
		problemsWith: () => faults.shift() ?? [],
	});
	expect(model.asked[1]?.user).toContain("tests/x.spec.ts has no slice");
});
