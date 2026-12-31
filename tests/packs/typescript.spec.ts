import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { GateAdapter, GateStage } from "../../src/core/contracts.ts";
import { runGates } from "../../src/gates/run-gates.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { typescriptPack } from "../../src/packs/typescript.ts";
import { aSetup, aTool } from "../support/a-gate.ts";
import { aProject } from "../support/a-project.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const SLOW = 60_000;
const check = (root: string) =>
	runGates({
		gates: typescriptPack(
			aSetup({
				runTool: toolRunner(SLOW),
				scope: { kind: "changed", files: ["src/add.ts"] },
			}),
		).gates,
		wanted: ["build", "lint", "test"],
		repoRoot: root,
		oraclePaths: ["tests/add.spec.ts"],
	});

it("passes a clean project", { timeout: SLOW }, async () => {
	expect(await check(aProject())).toEqual({ passed: true });
});

it("finds a type error", { timeout: SLOW }, async () => {
	const root = aProject({
		"src/add.ts":
			'export const add = (a: number, b: number): number => "a + b";\n',
	});
	expect(await check(root)).toMatchObject({
		packet: { stage: "build", items: [{ file: "src/add.ts", code: "TS2322" }] },
	});
});

it("finds an error that an edit causes in another file", {
	timeout: SLOW,
}, async () => {
	const root = aProject();
	await check(root);
	putFile(
		root,
		"src/add.ts",
		"export const add = (a: string, b: string): string => a + b;\n",
	);
	expect(await check(root)).toMatchObject({
		packet: { stage: "build", items: [{ file: "tests/add.spec.ts" }] },
	});
});

it("finds a lint error that cannot be mended safely", {
	timeout: SLOW,
}, async () => {
	const root = aProject({
		"src/add.ts":
			"export const add = (a: number, b: number): number => {\n\tdebugger;\n\treturn a + b;\n};\n",
	});
	expect(await check(root)).toMatchObject({
		packet: {
			stage: "lint",
			items: [{ file: "src/add.ts", code: "lint/suspicious/noDebugger" }],
		},
	});
});

it("mends spacing without asking a model", { timeout: SLOW }, async () => {
	const root = aProject({
		"src/add.ts": "export const add = (a: number,b: number): number => a+b\n",
	});
	await check(root);
	expect(readFileSync(join(root, "src/add.ts"), "utf8")).toBe(
		"export const add = (a: number, b: number): number => a + b;\n",
	);
});

it("finds a failing test, with what it wanted and got", {
	timeout: SLOW,
}, async () => {
	const root = aProject({
		"src/add.ts":
			"export const add = (a: number, b: number): number => a - b;\n",
	});
	expect(await check(root)).toMatchObject({
		packet: {
			stage: "test",
			items: [
				{
					file: "tests/add.spec.ts",
					message: expect.stringContaining("adds: expected +0 to be 2"),
				},
			],
		},
	});
});

const aGate = (stage: GateStage, ran: string[]): GateAdapter => ({
	stage,
	run: async () => {
		ran.push(stage);
		return { passed: true };
	},
});

it("lets a project replace the lint gate and keep the type gate", async () => {
	const own: string[] = [];
	const { runTool, commands } = aTool();
	const { gates } = typescriptPack(aSetup({ runTool }));
	await runGates({
		gates: { ...gates, lint: aGate("lint", own) },
		wanted: ["build", "lint"],
		repoRoot: aRepo(),
		oraclePaths: [],
	});
	expect([
		...commands.map(({ tool }) => tool.split("/").at(-1)),
		...own,
	]).toEqual(["tsc", "lint"]);
});

it("runs a pack for another language", async () => {
	const ran: string[] = [];
	await runGates({
		gates: { test: aGate("test", ran), build: aGate("build", ran) },
		wanted: ["build", "test"],
		repoRoot: "/go-repo",
		oraclePaths: ["login_test.go"],
	});
	expect(ran).toEqual(["build", "test"]);
});

it("names each gate by its own stage", () => {
	const { gates } = typescriptPack(aSetup());
	for (const [stage, gate] of Object.entries(gates))
		expect(gate?.stage, stage).toBe(stage);
});
