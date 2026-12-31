import { expect, it } from "vitest";
import { loadPack } from "../../src/cli/load-pack.ts";
import { toolRunner } from "../../src/gates/index.ts";
import { aSetup } from "../support/a-gate.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const packOf = async (settings: object, files: Record<string, string> = {}) => {
	const root = aRepo();
	putFile(root, "ratchet.json", JSON.stringify(settings));
	for (const [path, text] of Object.entries(files)) putFile(root, path, text);
	const pack = (await loadPack(root))(aSetup({ runTool: toolRunner(5000) }));
	return { root, pack: { ...pack } as Record<string, never> & typeof pack };
};
const TEST = { run: ["sh", "-c", "exit 0"] };

it("knows a project of any language by its commands", async () => {
	const { pack } = await packOf({ checks: { test: TEST } });
	expect([Object.keys(pack.gates), pack.notUsed]).toEqual([
		["test"],
		["build", "lint", "mutation", "security"],
	]);
});

it("adds a project's own checks to those of its language, in order", async () => {
	const { pack } = await packOf(
		{ checks: { contracts: TEST, licences: TEST, lint: false } },
		{ "tsconfig.json": "{}" },
	);
	expect([pack.checks?.map(({ stage }) => stage), pack.notUsed]).toEqual([
		["contracts", "licences"],
		["lint"],
	]);
	expect(Object.keys(pack.gates)).toContain("build");
});

it("runs one test file as the project says", async () => {
	const { root, pack } = await packOf({
		checks: {
			test: {
				...TEST,
				runOne: ["sh", "-c", 'test "$0" = tests/a.py', "{file}"],
			},
		},
	});
	const { runTests } = pack as { runTests?: (r: string, f: string) => unknown };
	expect([
		await runTests?.(root, "tests/a.py"),
		await runTests?.(root, "tests/b.py"),
	]).toEqual([{ passed: true }, { passed: false }]);
});

it.each([
	["a slip in a name", { chekcs: {} }, "chekcs"],
	["no way to switch the tests off", { checks: { test: false } }, "test"],
	["a pattern that is none", { checks: { a: { ...TEST, failure: "(" } } }, "a"],
	[
		"no file in runOne",
		{ checks: { test: { ...TEST, runOne: ["x"] } } },
		"{file}",
	],
	["too many tries", { tries: { T1: 11 } }, "tries"],
])("refuses %s", async (_, settings, words) => {
	await expect(packOf(settings)).rejects.toThrow(words);
});

it("tells the agent how to say what the checks are", async () => {
	await expect(loadPack(aRepo())).rejects.toThrow(
		/Find out how.*ratchet\.json/s,
	);
});
