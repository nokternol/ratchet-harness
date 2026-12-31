import { expect, it } from "vitest";
import { typescriptCurator } from "../../src/packs/typescript/typescript-curator.ts";
import { aTsProject } from "../support/a-ts-project.ts";

const pathsFor = async (...named: string[]) => {
	const root = aTsProject({
		"src/main.ts": "export const main = 1;\n",
		"src/money.ts": "export interface Money {\n\treadonly pence: number;\n}\n",
		"src/use.ts": "export type MoneyList = string[];\n",
	});
	const { paths } = await typescriptCurator.curate(
		root,
		["src/main.ts"],
		undefined,
		{ named },
	);
	return paths;
};

it("shows the file that exports a name nobody imports yet", async () => {
	expect(await pathsFor("Money")).toEqual(["src/money.ts"]);
});

it("shows nothing for a name that the project does not export", async () => {
	expect(await pathsFor("Euro", "constructor")).toEqual([]);
});

it("does not show the file being written for its own name", async () => {
	expect(await pathsFor("main")).toEqual([]);
});
