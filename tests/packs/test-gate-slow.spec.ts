import { expect, it } from "vitest";
import { testGate } from "../../src/packs/typescript/test-gate.ts";
import { aSetup, aTestFile, aToolInTurn } from "../support/a-gate.ts";
import { aRepo } from "../support/a-repo.ts";

const REPORT = "node_modules/.cache/ratchet/tests.json";
const oracle = "tests/login.spec.ts";
const reporting = (message?: string) => {
	const errors = message === undefined ? [] : [{ name: "Error", message }];
	const state = message === undefined ? "passed" : "failed";
	const files = [aTestFile({ tests: [{ name: "saves", state, errors }] })];
	return {
		exitCode: errors.length,
		writes: { [REPORT]: JSON.stringify({ files }) },
	};
};
const slow = reporting("Test timed out in 5000ms.");
const check = async (...turns: ReturnType<typeof reporting>[]) => {
	const { runTool, commands } = aToolInTurn(...turns);
	const result = await testGate(aSetup({ runTool })).run(aRepo(), [oracle]);
	return { passed: result.passed, runs: commands.length };
};

it("passes when the second run passes", async () => {
	expect(await check(slow, reporting())).toEqual({ passed: true, runs: 2 });
});

it("fails when it runs out of time twice", async () => {
	expect(await check(slow, slow)).toEqual({ passed: false, runs: 2 });
});

it("runs an ordinary failure once", async () => {
	expect(await check(reporting("expected 1 to be 2"))).toEqual({
		passed: false,
		runs: 1,
	});
});
