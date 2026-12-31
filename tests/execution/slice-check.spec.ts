import { expect, it } from "vitest";
import type { GateStage } from "../../src/core/contracts.ts";
import { sliceCheck } from "../../src/execution/slice-check.ts";
import { TimedOutError } from "../../src/gates/broken-tool.ts";
import type { GateResult, GateSetup } from "../../src/gates/gate-types.ts";
import { tryLock } from "../../src/gates/try-lock.ts";
import { aTool } from "../support/a-gate.ts";
import { aLockName } from "../support/a-lock.ts";
import { aPacket } from "../support/a-packet.ts";
import { aSlice } from "../support/a-plan.ts";

type Ran = {
	readonly stage: GateStage;
	readonly setup: GateSetup;
	readonly tests: readonly string[];
};
const pass: GateResult = { passed: true };
const change = { path: "src/login.ts", before: undefined, after: "1\n" };

const setUp = (
	answer: (ran: Ran) => Promise<GateResult> = async () => pass,
	gates: GateStage[] = ["test", "mutation"],
) => {
	const ran: Ran[] = [];
	const slice = aSlice({ id: "login" });
	const lockName = aLockName();
	const gate = (stage: GateStage, setup: GateSetup) => ({
		stage,
		run: async (_: string, tests: string[]) => {
			const run = { stage, setup, tests };
			ran.push(run);
			return answer(run);
		},
	});
	const check = sliceCheck({
		packFor: (setup) => ({
			gates: { test: gate("test", setup), mutation: gate("mutation", setup) },
		}),
		runTool: aTool().runTool,
		repoRoot: "/repo",
		slice: {
			...slice,
			harness: { ...slice.harness, gates, mutation_threshold: 80 },
		},
		pendingOracles: ["tests/later.spec.ts"],
		lockName,
	});
	const seen = () =>
		ran.map(({ stage, setup }) => `${stage} ${setup.scope.kind}`);
	return { check, ran, seen, lockName };
};

it("checks what changed, then everything", async () => {
	const { check, seen } = setUp();
	await check([change]);
	expect(seen()).toEqual(["test changed", "test all", "mutation all"]);
});

it("passes when all of it does", async () => {
	expect(await setUp().check([change])).toEqual(pass);
});

it("checks everything at once when nothing has changed", async () => {
	const { check, seen } = setUp();
	await check([]);
	expect(seen()).toEqual(["test all", "mutation all"]);
});

it("stops at a failure in what changed", async () => {
	const failed: GateResult = { passed: false, packet: aPacket("a") };
	const { check, seen } = setUp(async () => failed);
	await check([change]);
	expect(seen()).toEqual(["test changed"]);
});

it("fails when only the whole check does", async () => {
	const failed: GateResult = { passed: false, packet: aPacket("a") };
	const { check } = setUp(async ({ setup }) =>
		setup.scope.kind === "all" ? failed : pass,
	);
	expect(await check([change])).toEqual(failed);
});

it("tells the gates all that they need", async () => {
	const { check, ran } = setUp();
	await check([change]);
	expect(ran[0]).toMatchObject({
		tests: ["tests/login.spec.ts"],
		setup: {
			scope: { kind: "changed", files: ["src/login.ts"] },
			pendingOracles: ["tests/later.spec.ts"],
			changedLines: ["src/login.ts:1-1"],
			mutationThreshold: 80,
		},
	});
});

it("runs only the gates the slice names", async () => {
	const { check, seen } = setUp(undefined, ["test"]);
	await check([]);
	expect(seen()).toEqual(["test all"]);
});

it("runs a check that ran out of time once more", async () => {
	let runs = 0;
	const { check } = setUp(async () => {
		runs += 1;
		if (runs === 1) throw new TimedOutError("vitest", "too slow");
		return pass;
	});
	expect(await check([])).toEqual(pass);
});

it("holds the machine's lock while it checks", async () => {
	const held: boolean[] = [];
	const { check, lockName } = setUp(async () => {
		held.push((await tryLock(lockName)) === undefined);
		return pass;
	});
	await check([]);
	expect(held).toEqual([true, true]);
});
