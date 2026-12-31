import { expect, it } from "vitest";
import { testGate } from "../../src/packs/typescript/test-gate.ts";
import { aSetup, aTestFile, aTool } from "../support/a-gate.ts";
import { aRepo } from "../support/a-repo.ts";

const run = (oraclePaths: string[]) => {
	const files = [aTestFile({ path: "tests/login.spec.ts" })];
	const { runTool } = aTool({
		writes: {
			"node_modules/.cache/ratchet/tests.json": JSON.stringify({ files }),
		},
	});
	return testGate(aSetup({ runTool })).run(aRepo(), oraclePaths);
};

it("does not pass a run that left out one of the slice's tests", async () => {
	await expect(
		run(["tests/login.spec.ts", "tests/logout.spec.ts"]),
	).rejects.toThrow("vitest: it did not run: tests/logout.spec.ts");
});

it("passes a run that holds all of the slice's tests", async () => {
	expect(await run(["tests/login.spec.ts"])).toEqual({ passed: true });
});

it("names every test that did not run", async () => {
	await expect(run(["a.spec.ts", "b.spec.ts"])).rejects.toThrow(
		"it did not run: a.spec.ts, b.spec.ts",
	);
});
