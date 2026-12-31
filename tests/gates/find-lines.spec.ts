import { expect, it } from "vitest";
import { findLines } from "../../src/gates/find-lines.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aGitRepo } from "../support/a-git-repo.ts";

const run = toolRunner(10_000);
const repo = () =>
	aGitRepo({
		".gitignore": "private.txt\n",
		"private.txt": "total\n",
		"node_modules/a.js": "total\n",
		"src/two words.ts": "one\n\tkey: total: 3\n",
		"src/b.ts": "subtotal\n",
	});

it("finds whole words, in new files too, and never in ignored ones", async () => {
	expect(await findLines(run, repo(), "total", { wholeWord: true })).toEqual([
		{ path: "src/two words.ts", line: 2, text: "\tkey: total: 3" },
	]);
});

it("finds words inside others when asked for no more", async () => {
	const found = await findLines(run, repo(), "total");
	expect(found.map(({ path }) => path)).toEqual([
		"src/b.ts",
		"src/two words.ts",
	]);
});

it("finds nothing without failing, and takes no words as an option", async () => {
	expect(await findLines(run, repo(), "--help")).toEqual([]);
});

it("stops a program that has said all that is wanted", async () => {
	const { exitCode, stdout } = await run({
		...{ tool: "yes", args: [], cwd: "/", mostOutput: 1000 },
	});
	expect([exitCode, stdout.length >= 1000]).toEqual([0, true]);
});
