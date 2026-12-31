import { expect, it } from "vitest";
import { typescriptCurator } from "../../src/packs/typescript/typescript-curator.ts";
import { aTsProject, importing } from "../support/a-ts-project.ts";

const project = () =>
	aTsProject({
		"src/a.ts": "export const a: number = 1;\n",
		"src/b.ts": "export const b: number = 2;\n",
		"src/main.ts": `${importing("a", "./a.ts")}${importing("b", "./b.ts")}export const main = a + b;\n`,
	});
const curate = (most?: number) =>
	typescriptCurator.curate(project(), ["src/main.ts"], most);

it("gives everything when all of it just fits", async () => {
	const all = await curate();
	expect(await curate(all.formatted.length)).toEqual(all);
});

it("leaves out a whole file when one character is short", async () => {
	const all = await curate();
	const { paths } = await curate(all.formatted.length - 1);
	expect(paths).toEqual(["src/a.ts"]);
});

it("shows nothing of a file it left out", async () => {
	const all = await curate();
	const { formatted } = await curate(all.formatted.length - 1);
	expect(formatted).not.toContain("src/b.ts");
});

it("gives nothing when nothing fits", async () => {
	expect(await curate(3)).toEqual({ paths: [], formatted: "" });
});
