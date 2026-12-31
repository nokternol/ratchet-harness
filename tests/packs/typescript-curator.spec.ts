import { expect, it } from "vitest";
import { typescriptCurator } from "../../src/packs/typescript/typescript-curator.ts";
import { aTsProject, importing } from "../support/a-ts-project.ts";

const project = () =>
	aTsProject({
		"src/deep.ts": 'export const deep = "deep";\n',
		"src/util.ts": `${importing("deep", "./deep.ts")}export const twice = (n: number) => ({ n: n * 2, deep });\n`,
		"src/lib/money.ts": "export type Money = { readonly pence: number };\n",
		"src/main.ts": `${importing("twice", "./util.ts")}${importing("sum", "sums")}export const main = () => sum(twice(1).n);\n`,
		"tests/main.spec.ts": [
			importing("type Money", "#lib/money.ts"),
			importing("main", "../src/main.ts"),
			importing("later", "../src/later.ts"),
			importing("twice", "../src/util.ts"),
			"export const seen: Money = { pence: main() + later + twice(1).n };\n",
		].join(""),
		"node_modules/sums/package.json":
			'{ "name": "sums", "type": "module", "types": "index.d.ts" }',
		"node_modules/sums/index.d.ts":
			"export declare const sum: (n: number) => number;\n",
	});
const pathsFor = async (...files: string[]) =>
	(await typescriptCurator.curate(project(), files)).paths;

it("gives the direct local imports, each once", async () => {
	expect(await pathsFor("src/main.ts", "tests/main.spec.ts")).toEqual([
		"src/util.ts",
		"src/lib/money.ts",
	]);
});

it("leaves out packages", async () => {
	expect(await pathsFor("src/main.ts")).toEqual(["src/util.ts"]);
});

it("leaves out the files it was asked about", async () => {
	expect(await pathsFor("tests/main.spec.ts", "src/main.ts")).not.toContain(
		"src/main.ts",
	);
});

it("carries on when a file is not written yet", async () => {
	expect(await pathsFor("src/later.ts", "tests/main.spec.ts")).toContain(
		"src/util.ts",
	);
});

it("gives types that nobody wrote down, under the file's path", async () => {
	const { formatted } = await typescriptCurator.curate(project(), [
		"src/main.ts",
	]);
	expect(formatted.replace(/\s+/g, " ").trim()).toBe(
		"// src/util.ts export declare const twice: (n: number) => { n: number; deep: string; };",
	);
});

it("gives nothing for a file that imports nothing", async () => {
	expect(await typescriptCurator.curate(project(), ["src/deep.ts"])).toEqual({
		paths: [],
		formatted: "",
	});
});

it("refuses a project it cannot open", async () => {
	await expect(
		typescriptCurator.curate("/no/such/project", ["src/a.ts"]),
	).rejects.toThrow("tsconfig.json");
});
