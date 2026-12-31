import { expect, it } from "vitest";
import { writePlan } from "../../src/compiler/write-plan.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";
import { aRepo, jsonIn } from "../support/a-repo.ts";

const first = aPlan();
const second = aPlan({ slices: [aSlice({ id: "other" })] });

it("says the plan is already there", () => {
	const root = aRepo();
	writePlan(root, first);
	expect(writePlan(root, second)).toEqual([
		{ kind: "PLAN_EXISTS", plan_id: "accounts" },
	]);
});

it("leaves the first plan as it was", () => {
	const root = aRepo();
	writePlan(root, first);
	writePlan(root, second);
	expect(jsonIn(root, ".plans/accounts/manifest.json")).toMatchObject({
		execution_order: ["login", "logout"],
	});
});
