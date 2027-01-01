import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { toolRunner } from "../../src/gates/index.ts";
import * as git from "../../src/git/index.ts";
import { putFile } from "../support/a-repo.ts";

/** The only tests that ask the real git. They share one sandbox, which no test changes. */
const run = toolRunner(10_000);
let sandbox = "";
/** Has one commit, then a changed file, a new one and one that is gone. */
let repo = "";
/** Is a repo with no commit. */
let bare = "";
/** Is no repo. */
let plain = "";

/** The sandbox's own word on all that a user's settings could change. */
const SETTINGS = {
	"user.name": "a",
	"user.email": "a@b.c",
	"commit.gpgsign": "false",
	"core.autocrlf": "false",
	"core.excludesFile": "",
	"core.hooksPath": "",
};

beforeAll(async () => {
	sandbox = mkdtempSync(join(tmpdir(), "ratchet-git-"));
	const folder = (name: string): string => {
		const made = join(sandbox, name);
		mkdirSync(made);
		return made;
	};
	repo = folder("repo");
	bare = folder("bare");
	plain = folder("plain");
	const asks = (...args: string[]) => execFileSync("git", args, { cwd: repo });
	await git.startRepo(run, repo);
	await git.startRepo(run, bare);
	for (const [name, value] of Object.entries(SETTINGS))
		asks("config", name, value);
	putFile(repo, ".gitignore", "private.txt\n");
	putFile(repo, "private.txt", "total\n");
	putFile(repo, "node_modules/a.js", "total\n");
	putFile(repo, "src/two words.ts", "one\n\tkey: total: 3\n");
	putFile(repo, "src/b.ts", "before\n");
	putFile(repo, "src/gone.ts", "");
	asks("add", "--all");
	asks("commit", "-qm", "First");
	putFile(repo, "src/b.ts", "subtotal\n");
	putFile(repo, "src/new.ts", "subtotal\n");
	rmSync(join(repo, "src/gone.ts"));
});

afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

it("lists new files and tracked ones, and none that git ignores", async () => {
	expect([...(await git.repoFiles(run, repo))].sort()).toEqual([
		...[".gitignore", "node_modules/a.js", "src/b.ts", "src/gone.ts"],
		...["src/new.ts", "src/two words.ts"],
	]);
});

it("lists the tracked files that are gone", async () => {
	expect(await git.deletedFiles(run, repo)).toEqual(["src/gone.ts"]);
});

it("lists nothing in a folder that it does not know", async () => {
	await expect(git.repoFiles(run, plain)).rejects.toThrow(
		"git: it could not list the files",
	);
});

it("gives the same hash only to files that hold the same", async () => {
	const paths = ["src/b.ts", "src/new.ts", "src/two words.ts"];
	const hashes = await git.contentHashes(run, repo, paths);
	const [changed, added, other] = paths.map((path) => hashes.get(path));
	expect(changed).toMatch(/^[0-9a-f]{40,}$/);
	expect([added, other === changed]).toEqual([changed, false]);
});

it("gives no hashes when it cannot read a file", async () => {
	await expect(
		git.contentHashes(run, repo, ["src/b.ts", "src/gone.ts"]),
	).rejects.toThrow("git: it could not hash the files");
});

it("finds whole words, and never in ignored files", async () => {
	expect(await git.findLines(run, repo, "total", { wholeWord: true })).toEqual([
		{ path: "src/two words.ts", line: 2, text: "\tkey: total: 3" },
	]);
});

it("finds words inside others, in new files too", async () => {
	const found = await git.findLines(run, repo, "total");
	expect(found.map(({ path }) => path).sort()).toEqual([
		...["src/b.ts", "src/new.ts", "src/two words.ts"],
	]);
});

it("finds nothing without failing, and takes no words as an option", async () => {
	expect(await git.findLines(run, repo, "--help")).toEqual([]);
});

it.each([
	["HEAD", true],
	["nowhere", false],
	["--all", false],
])("knows whether %s names a commit", async (name, isOne) => {
	const found = await git.commitNamed(run, repo, name);
	expect(/^[0-9a-f]{40,}$/.test(found ?? "")).toBe(isOne);
});

it("knows no commit before there is one", async () => {
	expect(await git.commitNamed(run, bare)).toBeUndefined();
});

it.each([
	["src/b.ts", "before\n"],
	["src/new.ts", undefined],
])("gives what %s held at a commit", async (path, text) => {
	expect(await git.textAt(run, repo, "HEAD", path)).toBe(text);
});

it("names the tracked files that differ from a commit", async () => {
	expect(await git.changedSince(run, repo, "HEAD")).toEqual([
		...["src/b.ts", "src/gone.ts"],
	]);
});

it("cannot say what differs from a commit that is not there", async () => {
	const gone = "0123456789012345678901234567890123456789";
	expect(await git.changedSince(run, repo, gone)).toBeUndefined();
});
