import { expect, it } from "vitest";
import { harnessFor } from "../../src/compiler/grade-rules.ts";
import type { ComplexityGrade, GateStage } from "../../src/core/index.ts";
import { aDraft } from "../support/a-draft.ts";

const held = (grade: ComplexityGrade, gates: GateStage[] = []) => {
	const { harness } = aDraft({ id: "login" });
	const { allowed_write_globs, readonly_oracle_paths, ...rest } = harnessFor(
		grade,
		{ ...harness, gates },
	);
	return rest;
};

it.each([
	["T1_MECHANICAL", ["build", "lint", "test"], 3],
	["T2_INTEGRATION", ["build", "lint", "test"], 5],
] as const)("holds %s work to its least", (grade, gates, tries) => {
	expect(held(grade)).toEqual({ gates, max_ratchet_iterations: tries });
});

it("holds T3_ARCHITECTURAL work to a mutation score too", () => {
	expect(held("T3_ARCHITECTURAL")).toEqual({
		gates: ["build", "lint", "test", "mutation"],
		max_ratchet_iterations: 5,
		mutation_threshold: 85,
	});
});

it("adds a gate the author names, in the order gates run", () => {
	expect(held("T2_INTEGRATION", ["mutation", "test"])).toEqual({
		gates: ["build", "lint", "test", "mutation"],
		max_ratchet_iterations: 5,
		mutation_threshold: 75,
	});
});
