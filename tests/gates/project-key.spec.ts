import { rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { projectKey } from "../../src/gates/project-key.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const keyOf = (root: string, settings: unknown = {}) =>
	projectKey(toolRunner(10_000), root, settings);
const files = { "src/a.ts": "one", ".gitignore": "out/\n" };

it("is the same for the same files, in any folder", async () => {
	expect(await keyOf(aGitRepo(files))).toBe(await keyOf(aGitRepo(files)));
});

it.each([
	{ change: "a file is edited", path: "src/a.ts" },
	{ change: "a file is added", path: "src/b.ts" },
])("changes when $change", async ({ path }) => {
	const root = aGitRepo(files);
	const before = await keyOf(root);
	putFile(root, path, "two");
	expect(await keyOf(root)).not.toBe(before);
});

it("changes when a file is deleted", async () => {
	const root = aGitRepo(files);
	const before = await keyOf(root);
	rmSync(join(root, "src/a.ts"));
	expect(await keyOf(root)).not.toBe(before);
});

it("changes when a setting changes", async () => {
	const root = aGitRepo(files);
	expect(await keyOf(root, { scope: "all" })).not.toBe(
		await keyOf(root, { scope: "changed" }),
	);
});

it("stays the same when a file git ignores changes", async () => {
	const root = aGitRepo(files);
	const before = await keyOf(root);
	putFile(root, "out/report.json", "new");
	expect(await keyOf(root)).toBe(before);
});

it("refuses a folder that git does not know", async () => {
	await expect(keyOf(aRepo())).rejects.toThrow(
		"git: it could not list the files",
	);
});
