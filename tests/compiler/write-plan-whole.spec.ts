import { expect, it } from "vitest";
import { writePlan } from "../../src/compiler/write-plan.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";
import { aRepo, plansIn } from "../support/a-repo.ts";

const plan = aPlan({
	slices: [aSlice({ id: "login" }), { ...aSlice(), id: "no-folder/logout" }],
});

it("leaves nothing behind when a slice cannot be written", () => {
	const root = aRepo();
	try {
		writePlan(root, plan);
	} catch {}
	expect(plansIn(root)).toEqual([]);
});

it("still says that writing failed", () => {
	expect(() => writePlan(aRepo(), plan)).toThrow("ENOENT");
});

it("leaves only the plan when all is written", () => {
	const root = aRepo();
	writePlan(root, aPlan());
	expect(plansIn(root)).toEqual(["accounts"]);
});
