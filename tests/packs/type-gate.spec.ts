import { expect, it } from "vitest";
import { typeGate } from "../../src/packs/typescript/type-gate.ts";
import { aSetup, aTool } from "../support/a-gate.ts";

it("asks tsc to check the project and remember what it checked", async () => {
	const { runTool, commands } = aTool();
	await typeGate(aSetup({ runTool })).run("/repo", []);
	expect(commands).toEqual([
		{
			tool: "/repo/node_modules/.bin/tsc",
			args: [
				"--noEmit",
				"--incremental",
				"--tsBuildInfoFile",
				"node_modules/.cache/ratchet/tsc.tsbuildinfo",
				"--pretty",
				"false",
			],
			cwd: "/repo",
		},
	]);
});

it("fails with the type errors", async () => {
	const stdout = "src/a.ts(2,5): error TS2322: Wrong type.\n";
	const { runTool } = aTool({ exitCode: 2, stdout });
	expect(await typeGate(aSetup({ runTool })).run("/repo", [])).toMatchObject({
		passed: false,
		packet: { stage: "build", items: [{ file: "src/a.ts", code: "TS2322" }] },
	});
});

it("calls tsc broken when it fails without a type error", async () => {
	const { runTool } = aTool({ exitCode: 1, stdout: "Out of memory" });
	await expect(typeGate(aSetup({ runTool })).run("/repo", [])).rejects.toThrow(
		"tsc: exit code 1",
	);
});
