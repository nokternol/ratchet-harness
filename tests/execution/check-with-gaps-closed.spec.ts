import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
	type AddTests,
	checkWithGapsClosed,
} from "../../src/execution/check-with-gaps-closed.ts";
import type { GateResult } from "../../src/gates/index.ts";
import { aPacket } from "../support/a-packet.ts";
import { aSlice } from "../support/a-plan.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const PASSED: GateResult = { passed: true };
const failedAt = (stage: "test" | "mutation"): GateResult => ({
	passed: false,
	packet: aPacket(stage, { stage }),
});

const checking = (answers: readonly GateResult[], addTests?: AddTests) => {
	const root = aRepo();
	const given: (readonly string[])[] = [];
	let checked = 0;
	const add: AddTests = async (_slice, _survivors, tests) => {
		given.push(tests);
		const file = `tests/gaps-${given.length}.spec.ts`;
		putFile(root, file, "");
		return file;
	};
	const closing = checkWithGapsClosed(
		async () => answers[checked++] ?? failedAt("mutation"),
		aSlice({ id: "login" }),
		root,
		addTests ?? add,
	);
	return { ...closing, root, given, checked: () => checked };
};

it("checks again once a gap in the tests is closed", async () => {
	const { check, added } = checking([failedAt("mutation"), PASSED]);
	expect({ result: await check([]), added }).toEqual({
		result: PASSED,
		added: ["tests/gaps-1.spec.ts"],
	});
});

it("adds no tests for any other failure", async () => {
	const { check, added } = checking([failedAt("test")]);
	await check([]);
	expect(added).toEqual([]);
});

it("tells the builder of the mutants when no test can be had", async () => {
	const { check } = checking([failedAt("mutation")], async () => {
		throw new Error("The judge gave no answer");
	});
	expect(await check([])).toEqual(failedAt("mutation"));
});

it("closes gaps three times at most for one slice, whatever its tries", async () => {
	const { check, given, checked } = checking([]);
	await check([]);
	await check([]);
	expect({ rounds: given.length, checked: checked() }).toEqual({
		rounds: 3,
		checked: 5,
	});
});

it("gives the judge the tests added before", async () => {
	const { check, given } = checking([
		failedAt("mutation"),
		failedAt("mutation"),
		PASSED,
	]);
	await check([]);
	expect(given[1]?.at(-1)).toBe("tests/gaps-1.spec.ts");
});

it("takes its tests away when the slice is not built", async () => {
	const { check, undo, root } = checking([failedAt("mutation"), PASSED]);
	await check([]);
	undo();
	expect(existsSync(join(root, "tests/gaps-1.spec.ts"))).toBe(false);
});

it("leaves a test that the owner has changed since", async () => {
	const { check, undo, root } = checking([failedAt("mutation"), PASSED]);
	await check([]);
	putFile(root, "tests/gaps-1.spec.ts", "// the owner's own");
	undo();
	expect(existsSync(join(root, "tests/gaps-1.spec.ts"))).toBe(true);
});
