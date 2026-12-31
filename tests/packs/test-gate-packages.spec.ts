import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { testGate } from "../../src/packs/typescript/test-gate.ts";
import { aSetup } from "../support/a-gate.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const OURS = join(import.meta.dirname, "../../node_modules");
const aTest = (name: string, sum: number) =>
	`import { expect, it } from "vitest";\nit("${name}", () => { expect(1 + 1).toBe(${sum}); });\n`;

/** A real project whose tests are kept in two packages, each run from its own folder. */
const aProjectOfPackages = (tests: Record<string, string>): string => {
	const aPackage = (name: string) =>
		`export default { test: { name: "${name}", include: ["test/**/*.test.ts"] } };`;
	const root = aRepo();
	const files = {
		"package.json": '{ "type": "module" }',
		"vitest.config.ts":
			'export default { test: { projects: ["shop", "till"] } };',
		"shop/vitest.config.ts": aPackage("shop"),
		"till/vitest.config.ts": aPackage("till"),
		...tests,
	};
	for (const [path, text] of Object.entries(files)) putFile(root, path, text);
	mkdirSync(join(root, "node_modules/.bin"), { recursive: true });
	for (const tool of [".bin/vitest", "vitest"])
		symlinkSync(join(OURS, tool), join(root, "node_modules", tool));
	return root;
};

const run = (root: string, oracles: string[], pendingOracles: string[] = []) =>
	testGate(aSetup({ runTool: toolRunner(60_000), pendingOracles })).run(
		root,
		oracles,
	);

it("knows a package's test by its path from the top of the project", async () => {
	const root = aProjectOfPackages({
		"shop/test/sum.test.ts": aTest("adds up", 2),
	});
	expect(await run(root, ["shop/test/sum.test.ts"])).toEqual({ passed: true });
});

it("names a failed test's file by its path from the top of the project", async () => {
	const root = aProjectOfPackages({
		"shop/test/sum.test.ts": aTest("adds up", 3),
	});
	expect(await run(root, ["shop/test/sum.test.ts"])).toMatchObject({
		packet: { items: [{ file: "shop/test/sum.test.ts" }] },
	});
});

it("leaves out a later part's test in one package, and not its namesake in another", async () => {
	const root = aProjectOfPackages({
		"shop/test/sum.test.ts": aTest("is not built yet", 3),
		"till/test/sum.test.ts": aTest("adds up", 2),
	});
	expect(
		await run(root, ["till/test/sum.test.ts"], ["shop/test/sum.test.ts"]),
	).toEqual({ passed: true });
});
