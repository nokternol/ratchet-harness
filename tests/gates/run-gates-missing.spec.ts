import { expect, it } from "vitest";
import type { GateAdapter } from "../../src/core/contracts.ts";
import { runGates } from "../../src/gates/run-gates.ts";

const aBuildGate = () => {
	const ran: string[] = [];
	const build: GateAdapter = {
		stage: "build",
		run: async () => {
			ran.push("build");
			return { passed: true };
		},
	};
	return { build, ran };
};
const wanted = ["security", "mutation", "build"] as const;

it("names every gate the pack does not have", async () => {
	const { build } = aBuildGate();
	await expect(
		runGates({ gates: { build }, wanted, repoRoot: "/repo", oraclePaths: [] }),
	).rejects.toThrow("the pack has no gate for: mutation, security");
});

it("refuses before any gate has run", async () => {
	const { build, ran } = aBuildGate();
	await runGates({
		gates: { build },
		wanted,
		repoRoot: "/repo",
		oraclePaths: [],
	}).catch(() => undefined);
	expect(ran).toEqual([]);
});
