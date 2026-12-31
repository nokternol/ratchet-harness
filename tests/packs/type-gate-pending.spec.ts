import { expect, it } from "vitest";
import { typeGate } from "../../src/packs/typescript/type-gate.ts";
import { aSetup, aTool } from "../support/a-gate.ts";

const pendingOracles = ["tests/later.spec.ts"];
const later = "tests/later.spec.ts(1,8): error TS2307: Cannot find module.\n";
const mine = "src/a.ts(2,5): error TS2322: Wrong type.\n";

const check = (stdout: string) => {
	const { runTool } = aTool({ exitCode: 2, stdout });
	return typeGate(aSetup({ runTool, pendingOracles })).run("/repo", []);
};

it("passes when only tests of later slices have errors", async () => {
	expect(await check(later)).toEqual({ passed: true });
});

it("still fails for an error elsewhere", async () => {
	expect(await check(later + mine)).toMatchObject({
		passed: false,
		packet: { total_count: 1, items: [{ file: "src/a.ts" }] },
	});
});

it("still calls tsc broken when it names no error", async () => {
	await expect(check("Out of memory")).rejects.toThrow("tsc: exit code 2");
});
