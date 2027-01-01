import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { SliceSandbox } from "../../src/execution/slice-sandbox.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const sandboxIn = (root: string, writable: readonly string[]) =>
	new SliceSandbox({
		repoRoot: root,
		writable,
		oracles: ["tests/login.spec.ts", "tests/.hidden.spec.ts"],
		oneWayDoors: ["**/package.json"],
	});

it.each([
	["a file it names", "src/login.ts", ["src/login.ts"]],
	["a file in a new folder", "src/a/b.ts", ["src/**"]],
	["a hidden file", "src/.env.example", ["src/*"]],
	["a file with brackets in its name", "src/[id].ts", ["src/[id].ts"]],
	["a one-way door the plan names", "package.json", ["package.json"]],
])("writes %s", (_, path, writable) => {
	const root = aRepo();
	sandboxIn(root, writable).write(path, "new");
	expect(readFileSync(join(root, path), "utf8")).toBe("new");
});

const refused: [string, string, string[]][] = [
	["a file it was not given", "src/other.ts", ["src/login.ts"]],
	["its own test", "tests/login.spec.ts", ["**"]],
	["a hidden test", "tests/.hidden.spec.ts", ["**"]],
	["a one-way door that only a pattern covers", "package.json", ["**"]],
	["a hidden one-way door", ".tools/package.json", ["**"]],
	["the harness's settings", "ratchet.config.ts", ["ratchet.config.ts"]],
	["git's own files", ".git/config", ["**"]],
	["an installed package", "a/node_modules/b.js", ["**"]],
	["a plan", ".plans/accounts/manifest.json", ["**"]],
	["a file outside the repo", "../escaped.ts", ["**"]],
	["an absolute path", "/tmp/escaped.ts", ["**"]],
	["a path that doubles back", "src/../tests/login.spec.ts", ["**"]],
	["a folder", "src/", ["**"]],
];

it.each(refused)("refuses %s by name", (_, path, writable) => {
	expect(sandboxIn(aRepo(), writable).write(path, "new")).toEqual({
		ok: false,
		reason: expect.stringContaining(path),
	});
});

it.each(refused)("leaves the disk alone for %s", (_, path, writable) => {
	const root = aRepo();
	sandboxIn(root, writable).write(path, "new");
	expect(readdirSync(root)).toEqual([]);
});

it("refuses to put a file where a folder is", () => {
	const root = aRepo();
	putFile(root, "src/login/a.ts", "");
	expect(sandboxIn(root, ["src/**"]).write("src/login", "new").ok).toBe(false);
});

it("refuses to put a file inside a file", () => {
	const root = aRepo();
	putFile(root, "src/login", "text");
	expect(sandboxIn(root, ["src/**"]).write("src/login/a.ts", "new").ok).toBe(
		false,
	);
});

it("may write more once it is widened", () => {
	const root = aRepo();
	const sandbox = sandboxIn(root, ["src/login.ts"]);
	sandbox.widen(["src/money.ts"]);
	expect(sandbox.write("src/money.ts", "new")).toEqual({ ok: true });
});

it("may not write a test, however it is widened", () => {
	const root = aRepo();
	const sandbox = sandboxIn(root, ["src/login.ts"]);
	sandbox.widen(["tests/login.spec.ts"]);
	sandbox.write("tests/login.spec.ts", "new");
	expect(existsSync(join(root, "tests"))).toBe(false);
});

it.each([
	["its own test", "./tests/login.spec.ts"],
	["its own test, with a doubled slash", "tests//login.spec.ts"],
	["the harness's settings", "./ratchet.config.ts"],
])("refuses %s under another spelling", (_, path) => {
	const root = aRepo();
	sandboxIn(root, ["**"]).write(path, "new");
	expect(readdirSync(root)).toEqual([]);
});

it("refuses a test with brackets in its name", () => {
	const sandbox = new SliceSandbox({
		repoRoot: aRepo(),
		writable: ["**"],
		oracles: ["tests/[id].spec.ts"],
		oneWayDoors: [],
	});
	expect(sandbox.write("tests/[id].spec.ts", "new").ok).toBe(false);
});

it("writes none of the files when one is refused", () => {
	const root = aRepo();
	putFile(root, "src/a.ts", "old");
	const sandbox = sandboxIn(root, ["src/a.ts"]);
	const files = new Map([
		["src/a.ts", "new"],
		["src/b.ts", "new"],
		["tests/login.spec.ts", "new"],
	]);
	expect(sandbox.writeAll(files)).toEqual({
		ok: false,
		reason: expect.stringMatching(/src\/b\.ts\n.*is a test/),
	});
	expect(readFileSync(join(root, "src/a.ts"), "utf8")).toBe("old");
});

it("keeps the last good work when a later file cannot be written", () => {
	const root = aRepo();
	putFile(root, "src/a.ts", "old");
	const sandbox = sandboxIn(root, ["src/**"]);
	sandbox.write("src/a.ts", "good");
	const files = new Map([
		["src/new.ts", "half"],
		["src/a.ts", "half"],
		["src/a.ts/b.ts", "half"],
	]);
	expect(sandbox.writeAll(files).ok).toBe(false);
	expect(sandbox.changes()).toEqual([
		{ path: "src/a.ts", before: "old", after: "good" },
	]);
	expect([
		readFileSync(join(root, "src/a.ts"), "utf8"),
		existsSync(join(root, "src/new.ts")),
	]).toEqual(["good", false]);
});
