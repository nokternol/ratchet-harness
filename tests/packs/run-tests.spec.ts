import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { toolRunner } from "../../src/gates/index.ts";
import { runTests } from "../../src/packs/typescript/run-tests.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const LINKED_MODULES = fileURLToPath(
	new URL("../../node_modules", import.meta.url),
);

const aVitestProject = (files: Readonly<Record<string, string>>): string => {
	const root = aRepo();
	putFile(root, "package.json", JSON.stringify({ type: "module" }));
	putFile(root, "vitest.config.ts", "export default {};");
	symlinkSync(LINKED_MODULES, join(root, "node_modules"), "dir");
	for (const [path, text] of Object.entries(files)) putFile(root, path, text);
	return root;
};

const runFile = (root: string, file: string) =>
	runTests(toolRunner(60_000))(root, file);

it("says what became of each test in the file", async () => {
	const root = aVitestProject({
		"tests/sample.spec.ts": `import { expect, it } from "vitest";
it("one", () => expect(1).toBe(1));
it("two", () => expect(1).toBe(2));
it.skip("three", () => expect(1).toBe(1));
`,
	});
	expect(await runFile(root, "tests/sample.spec.ts")).toEqual([
		{ name: "one", state: "passed" },
		{ name: "two", state: "failed" },
		{ name: "three", state: "skipped" },
	]);
}, 60_000);

it("runs each test against a contract nobody has built", async () => {
	const root = aVitestProject({
		"src/totals.ts":
			"export declare const total: (amounts: readonly number[]) => number;\n",
		"tests/totals.spec.ts": `import { expect, it } from "vitest";
import { total } from "../src/totals.ts";
it("adds the amounts", () => expect(total([1, 2])).toBe(3));
`,
	});
	expect(await runFile(root, "tests/totals.spec.ts")).toEqual([
		{ name: "adds the amounts", state: "failed" },
	]);
}, 60_000);
