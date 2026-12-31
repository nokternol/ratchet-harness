import { expect, it } from "vitest";
import { testGate } from "../../src/packs/typescript/test-gate.ts";
import { aSetup, aTestFile, aTool } from "../support/a-gate.ts";
import { aRepo } from "../support/a-repo.ts";

const oracle = "tests/login.spec.ts";
const REPORT = "node_modules/.cache/ratchet/tests.json";
const reporting = (files: ReturnType<typeof aTestFile>[]) => ({
	[REPORT]: JSON.stringify({ files }),
});
const failedFile = aTestFile({
	tests: [
		{
			name: "logs in",
			state: "failed",
			errors: [{ name: "AssertionError", message: "expected 1 to be 2" }],
		},
	],
});

const argsFor = async (telling: Parameters<typeof aSetup>[0]) => {
	const { runTool, commands } = aTool({ writes: reporting([aTestFile()]) });
	const root = aRepo();
	await testGate(aSetup({ runTool, ...telling })).run(root, [oracle]);
	return commands
		.flatMap(({ args }) => args)
		.map((arg) => arg.replace(/=.*vitest-reporter\.ts$/, "=OURS"))
		.map((arg) => arg.replace(`${root}/`, "<root>/"));
};

it("runs only tests related to the changed files while retrying", async () => {
	expect(
		await argsFor({ scope: { kind: "changed", files: ["src/login.ts"] } }),
	).toEqual([
		"related",
		"--run",
		"src/login.ts",
		oracle,
		"--passWithNoTests=false",
		"--reporter=OURS",
	]);
});

it("runs every test but those of later slices before a slice passes", async () => {
	expect(await argsFor({ pendingOracles: ["tests/later.spec.ts"] })).toEqual([
		"run",
		"--passWithNoTests=false",
		"--reporter=OURS",
		"--exclude=<root>/tests/later.spec.ts",
	]);
});

it("fails with the failed tests", async () => {
	const { runTool } = aTool({ exitCode: 1, writes: reporting([failedFile]) });
	expect(
		await testGate(aSetup({ runTool })).run(aRepo(), [oracle]),
	).toMatchObject({
		passed: false,
		packet: { items: [{ message: "logs in: expected 1 to be 2" }] },
	});
});

it("passes when every test passes", async () => {
	const { runTool } = aTool({ writes: reporting([aTestFile()]) });
	expect(await testGate(aSetup({ runTool })).run(aRepo(), [oracle])).toEqual({
		passed: true,
	});
});

it("calls vitest broken when it leaves no report", async () => {
	const { runTool } = aTool({ exitCode: 1 });
	await expect(
		testGate(aSetup({ runTool })).run(aRepo(), [oracle]),
	).rejects.toThrow("vitest: it gave no report");
});

it("calls vitest broken when it fails but names no failure", async () => {
	const { runTool } = aTool({ exitCode: 1, writes: reporting([aTestFile()]) });
	await expect(
		testGate(aSetup({ runTool })).run(aRepo(), [oracle]),
	).rejects.toThrow("vitest: exit code 1");
});
