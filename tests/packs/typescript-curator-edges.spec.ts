import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { typescriptCurator } from "../../src/packs/typescript/typescript-curator.ts";
import { aTsProject, importing } from "../support/a-ts-project.ts";

const programsStarted = () =>
	readdirSync("/proc/self/task")
		.flatMap((task) =>
			readFileSync(`/proc/self/task/${task}/children`, "utf8").split(" "),
		)
		.filter(Boolean);

it("shows a type file somebody wrote by hand as it is", async () => {
	const root = aTsProject({
		"src/shape.d.ts": "/** Pence. */\nexport type Money = number;\n",
		"src/main.ts": `${importing("type Money", "./shape.d.ts")}export const m: Money = 1;\n`,
	});
	expect(await typescriptCurator.curate(root, ["src/main.ts"])).toEqual({
		paths: ["src/shape.d.ts"],
		formatted:
			"// src/shape.d.ts\n/** Pence. */\nexport type Money = number;\n",
	});
});

it("leaves out files outside the project", async () => {
	const root = aTsProject({
		"inner/tsconfig.json":
			'{ "compilerOptions": { "module": "NodeNext", "allowImportingTsExtensions": true, "noEmit": true }, "include": ["src"] }',
		"secret.ts": "export const secret = 1;\n",
		"inner/src/main.ts": `${importing("secret", "../../secret.ts")}export const m = secret;\n`,
	});
	const { paths } = await typescriptCurator.curate(join(root, "inner"), [
		"src/main.ts",
	]);
	expect(paths).toEqual([]);
});

it("leaves out a package's file reached by its path", async () => {
	const root = aTsProject({
		"node_modules/sums/sum.ts": "export const sum = 1;\n",
		"src/main.ts": `${importing("sum", "../node_modules/sums/sum.ts")}export const m = sum;\n`,
	});
	const { paths } = await typescriptCurator.curate(root, ["src/main.ts"]);
	expect(paths).toEqual([]);
});

it("refuses a project file that is broken", async () => {
	const root = aTsProject({ "src/a.ts": "export const a = 1;\n" });
	writeFileSync(join(root, "tsconfig.json"), '{ "compilerOptions": ');
	await expect(typescriptCurator.curate(root, ["src/a.ts"])).rejects.toThrow(
		"Cannot open tsconfig.json",
	);
});

it("leaves no compiler running", async () => {
	const root = aTsProject({ "src/a.ts": "export const a = 1;\n" });
	await typescriptCurator.curate(root, ["src/a.ts"]);
	await expect.poll(programsStarted).toEqual([]);
});
