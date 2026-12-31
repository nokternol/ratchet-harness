import { expect, it } from "vitest";
import type { LanguagePack } from "../../src/core/contracts.ts";
import { typescriptPack } from "../../src/packs/typescript.ts";
import { aSetup } from "../support/a-gate.ts";
import { aTsProject, importing } from "../support/a-ts-project.ts";

it("shows a model the types of what a file imports", async () => {
	const root = aTsProject({
		"src/a.ts": "export const a: number = 1;\n",
		"src/main.ts": `${importing("a", "./a.ts")}export const main = a;\n`,
	});
	const pack: LanguagePack = typescriptPack(aSetup());
	const { paths } = await pack.curator.curate(root, ["src/main.ts"]);
	expect(paths).toEqual(["src/a.ts"]);
});
