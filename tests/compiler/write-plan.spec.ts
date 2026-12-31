import { expect, it } from "vitest";
import { writePlan } from "../../src/compiler/write-plan.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";
import { aRepo, jsonIn } from "../support/a-repo.ts";

it("puts the plan's ID, receipt and run order in the manifest", () => {
	const root = aRepo();
	const { slices, ...manifest } = aPlan();
	writePlan(root, { ...manifest, slices });
	expect(jsonIn(root, ".plans/accounts/manifest.json")).toEqual(manifest);
});

it("puts a slice in a file of its own, even one called manifest", () => {
	const root = aRepo();
	const slice = aSlice({ id: "manifest" });
	writePlan(root, aPlan({ slices: [slice] }));
	expect(jsonIn(root, ".plans/accounts/slices/manifest.json")).toEqual(slice);
});

it("reports no problems", () => {
	expect(writePlan(aRepo(), aPlan())).toEqual([]);
});
