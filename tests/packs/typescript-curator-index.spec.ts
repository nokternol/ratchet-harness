import { expect, it } from "vitest";
import { typescriptCurator } from "../../src/packs/typescript/typescript-curator.ts";
import { aTsProject, importing } from "../support/a-ts-project.ts";

const shownFor = (files: Readonly<Record<string, string>>) =>
	typescriptCurator.curate(
		aTsProject({
			"src/main.ts": `${importing("type Money", "./money/index.ts")}export const m: Money = 1;\n`,
			"src/money/types.ts": "export type Money = number;\n",
			...files,
		}),
		["src/main.ts"],
	);

it.each([
	["by name", 'export type { Money } from "./types.ts";\n', {}],
	["whole", 'export * from "./types.ts";\n', {}],
	[
		"through a second index",
		'export * from "./all.ts";\n',
		{ "src/money/all.ts": 'export * from "./types.ts";\n' },
	],
])("shows the types that an index passes on %s", async (_, index, more) => {
	const shown = await shownFor({ "src/money/index.ts": index, ...more });
	expect(shown.formatted).toContain("export type Money = number;");
});

it("ends when two files pass each other on", async () => {
	const shown = await shownFor({
		"src/money/index.ts": 'export * from "./types.ts";\n',
		"src/money/types.ts":
			'export * from "./index.ts";\nexport type Money = number;\n',
	});
	expect(shown.paths).toEqual(["src/money/index.ts", "src/money/types.ts"]);
});

it("does not show the file being written again when an index passes it on", async () => {
	const shown = await shownFor({
		"src/money/index.ts":
			'export * from "./types.ts";\nexport { m } from "../main.ts";\n',
	});
	expect(shown.paths).not.toContain("src/main.ts");
});

it("shows what is imported before what an index passes on", async () => {
	const shown = await shownFor({
		"src/money/index.ts": 'export * from "./types.ts";\n',
		"src/rate.ts": "export const rate: number = 2;\n",
		"src/main.ts": `${importing("type Money", "./money/index.ts")}${importing("rate", "./rate.ts")}export const m: Money = rate;\n`,
	});
	expect(shown.paths).toEqual([
		"src/money/index.ts",
		"src/rate.ts",
		"src/money/types.ts",
	]);
});

it("does not show a file that git ignores", async () => {
	const root = aTsProject({
		"src/main.ts": `${importing("type Money", "./money/index.ts")}export const m: Money = 1;\n`,
		"src/money/index.ts": 'export * from "./secret.ts";\n',
		"src/money/secret.ts": "export type Money = number;\n",
	});
	const { paths } = await typescriptCurator.curate(
		root,
		["src/main.ts"],
		undefined,
		{ isIgnored: (path) => path.endsWith("secret.ts") },
	);
	expect(paths).toEqual(["src/money/index.ts"]);
});
