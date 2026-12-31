import { rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { toolRunner } from "../../src/gates/index.ts";
import { importFaults } from "../../src/packs/typescript/import-rules.ts";
import { aProject } from "../support/a-project.ts";

const RULES = JSON.stringify({
	forbidden: [
		{
			name: "deep-modules",
			comment: "Another module may be used only through its index.ts.",
			severity: "error",
			from: { path: "^src/([^/]+)/" },
			to: { path: "^src/[^/]+/", pathNot: ["^src/$1/", "/index\\.ts$"] },
		},
		{ name: "no-circles", severity: "error", from: {}, to: { circular: true } },
		{ name: "no-old", severity: "warn", from: {}, to: { path: "old" } },
	],
	options: { tsPreCompilationDeps: true },
});
const MONEY = {
	"src/money/pence.ts": "export const pence = 1;\n",
	"src/money/index.ts": 'export { pence } from "./pence.ts";\n',
};
const importing = (path: string) =>
	`import { pence } from "${path}";\nexport const price = pence;\n`;

const faultsIn = (files: Readonly<Record<string, string>>) => {
	const root = aProject({ ".dependency-cruiser.json": RULES, ...files });
	return importFaults(toolRunner(30_000), root);
};

it("names an import that goes round an index", async () => {
	expect(
		await faultsIn({
			...MONEY,
			"src/shop/price.ts": importing("../money/pence.ts"),
		}),
	).toEqual([
		{
			stage: "lint",
			file: "src/shop/price.ts",
			code: "deep-modules",
			message:
				"It may not import src/money/pence.ts. Another module may be used only through its index.ts.",
		},
	]);
});

it("finds nothing wrong with an import through the index", async () => {
	expect(
		await faultsIn({
			...MONEY,
			"src/shop/price.ts": importing("../money/index.ts"),
		}),
	).toEqual([]);
});

it("names a rule that says no more of itself", async () => {
	const faults = await faultsIn({
		"src/a.ts": 'import { b } from "./b.ts";\nexport const a = () => b;\n',
		"src/b.ts": 'import { a } from "./a.ts";\nexport const b = () => a;\n',
	});
	expect(faults.map(({ message }) => message).sort()).toEqual([
		"It may not import src/a.ts.",
		"It may not import src/b.ts.",
	]);
});

it("lets a warning pass", async () => {
	expect(
		await faultsIn({
			"src/old.ts": "export const old = 1;\n",
			"src/new.ts":
				'import { old } from "./old.ts";\nexport const now = old;\n',
		}),
	).toEqual([]);
});

it("runs nothing in a project with no import rules", async () => {
	const never = async (): Promise<never> => {
		throw new Error("A tool was run");
	};
	expect(await importFaults(never, aProject())).toEqual([]);
});

it("calls the tool broken when the rules cannot be read", async () => {
	await expect(
		faultsIn({ ".dependency-cruiser.json": "{ nonsense" }),
	).rejects.toThrow("depcruise:");
});

it("runs nothing in a project with no src folder", async () => {
	const never = async (): Promise<never> => {
		throw new Error("A tool was run");
	};
	const root = aProject({ ".dependency-cruiser.json": RULES });
	rmSync(join(root, "src"), { recursive: true, force: true });
	expect(await importFaults(never, root)).toEqual([]);
});
