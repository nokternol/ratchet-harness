import { expect, it } from "vitest";
import { withoutUnused } from "../../src/cli/without-unused.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";

const plan = aPlan({
	slices: [
		aSlice({ id: "words" }),
		aSlice({
			id: "history",
			complexity: "T3_ARCHITECTURAL",
			signals: { harm_past_checks: "It could lose every saved total" },
		}),
	],
});
const gatesOf = ({ slices }: typeof plan) =>
	slices.map(({ harness }) => harness.gates);

it("takes a check that the project does without from every slice", () => {
	expect(gatesOf(withoutUnused(plan, ["mutation"]).plan)).toEqual([
		["build", "lint", "test"],
		["build", "lint", "test"],
	]);
});

it("names the slices that asked for it", () => {
	expect(withoutUnused(plan, ["mutation"]).leftOut).toEqual([
		"No mutation check, as this project does without it: history",
	]);
});

it("says nothing of a check that no slice asked for", () => {
	expect(withoutUnused(plan, ["security"]).leftOut).toEqual([]);
});

it("changes nothing when every check is used", () => {
	expect(withoutUnused(plan)).toEqual({ plan, leftOut: [] });
});

it("never does without the tests", () => {
	expect(() => withoutUnused(plan, ["test"])).toThrow(/test check/);
});
