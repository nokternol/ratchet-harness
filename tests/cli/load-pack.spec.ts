import { expect, it } from "vitest";
import { loadPack } from "../../src/cli/load-pack.ts";
import { aSetup } from "../support/a-gate.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const projectWith = (files: Record<string, string>): string => {
	const root = aRepo();
	for (const [path, text] of Object.entries(files)) putFile(root, path, text);
	return root;
};
const stagesOf = async (root: string) =>
	Object.keys((await loadPack(root))(aSetup()).gates);
const own = "export default () => ({ gates: { security: {} } });\n";

it("uses the project's own pack before the built-in one", async () => {
	const root = projectWith({ "ratchet.config.ts": own, "tsconfig.json": "{}" });
	expect(await stagesOf(root)).toEqual(["security"]);
});

it("uses the TypeScript pack for a project with a tsconfig.json", async () => {
	expect(await stagesOf(projectWith({ "tsconfig.json": "{}" }))).toEqual([
		"build",
		"lint",
		"test",
		"mutation",
	]);
});

it("refuses a project whose tools it cannot know", async () => {
	await expect(loadPack(aRepo())).rejects.toThrow("does not know");
});

it("refuses a config that exports no function", async () => {
	const root = projectWith({ "ratchet.config.ts": "export default {};\n" });
	await expect(loadPack(root)).rejects.toThrow("must export a function");
});
