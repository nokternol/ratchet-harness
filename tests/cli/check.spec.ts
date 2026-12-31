import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { check } from "../../src/cli/check.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { aLockName } from "../support/a-lock.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

/** A project whose one gate writes a line in ran.txt, which git ignores, each time it starts and ends. */
const project = () =>
	aGitRepo({
		".gitignore": "ran.txt\n",
		"ratchet.config.ts": `
import { appendFileSync } from "node:fs";
import { join } from "node:path";
const run = async (root: string) => {
	const log = (word: string) => appendFileSync(join(root, "ran.txt"), word + "\\n");
	log("start");
	await new Promise((resolve) => setTimeout(resolve, 50));
	log("end");
	return { passed: true };
};
export default () => ({ gates: { test: { stage: "test", run } } });
`,
	});
const ran = (root: string): string[] =>
	existsSync(join(root, "ran.txt"))
		? readFileSync(join(root, "ran.txt"), "utf8").trim().split("\n")
		: [];
const settings = () => ({
	cacheFolder: aRepo(),
	lockName: aLockName(),
	timeoutMs: 10_000,
	fresh: false,
});

it("gives the result of the project's gates", async () => {
	expect(await check({ repoRoot: project(), ...settings() })).toEqual({
		passed: true,
	});
});

it("runs the gates once when asked twice at the same time", async () => {
	const asked = { repoRoot: project(), ...settings() };
	await Promise.all([check(asked), check(asked)]);
	expect(ran(asked.repoRoot)).toEqual(["start", "end"]);
});

it("runs again when asked for a fresh result", async () => {
	const asked = { repoRoot: project(), ...settings() };
	await check(asked);
	await check({ ...asked, fresh: true });
	expect(ran(asked.repoRoot)).toEqual(["start", "end", "start", "end"]);
});

it("runs again when the code has changed", async () => {
	const asked = { repoRoot: project(), ...settings() };
	await check(asked);
	putFile(asked.repoRoot, "src/a.ts", "export const a = 1;\n");
	await check(asked);
	expect(ran(asked.repoRoot)).toEqual(["start", "end", "start", "end"]);
});
