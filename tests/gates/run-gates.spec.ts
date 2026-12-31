import { expect, it } from "vitest";
import type { GateAdapter, GateStage } from "../../src/core/contracts.ts";
import { buildFailurePacket } from "../../src/gates/failure-packet.ts";
import { runGates } from "../../src/gates/run-gates.ts";
import { aFailure } from "../support/a-failure.ts";

const failed = {
	passed: false as const,
	packet: buildFailurePacket("lint", [aFailure({ stage: "lint" })]),
};

/** Gates that note each stage they run. Those named in `failing` fail. */
const someGates = (failing: readonly GateStage[] = []) => {
	const ran: string[] = [];
	const gate = (stage: GateStage): GateAdapter => ({
		stage,
		run: async (repoRoot, oraclePaths) => {
			ran.push([stage, repoRoot, ...oraclePaths].join(" "));
			return failing.includes(stage) ? failed : { passed: true };
		},
	});
	const gates = {
		test: gate("test"),
		lint: gate("lint"),
		build: gate("build"),
	};
	return { gates, ran };
};
const place = { repoRoot: "/repo", oraclePaths: ["tests/a.spec.ts"] };

it("runs the wanted gates in the set order, whatever order they are asked for", async () => {
	const { gates, ran } = someGates();
	await runGates({ gates, wanted: ["test", "build"], ...place });
	expect(ran).toEqual([
		"build /repo tests/a.spec.ts",
		"test /repo tests/a.spec.ts",
	]);
});

it("passes when every wanted gate passes", async () => {
	const { gates } = someGates();
	expect(
		await runGates({ gates, wanted: ["build", "lint", "test"], ...place }),
	).toEqual({ passed: true });
});

it("runs nothing after the first gate that fails", async () => {
	const { gates, ran } = someGates(["lint"]);
	await runGates({ gates, wanted: ["build", "lint", "test"], ...place });
	expect(ran.length).toBe(2);
});

it("gives back the failures of the gate that failed", async () => {
	const { gates } = someGates(["lint"]);
	expect(
		await runGates({ gates, wanted: ["build", "lint", "test"], ...place }),
	).toEqual(failed);
});
