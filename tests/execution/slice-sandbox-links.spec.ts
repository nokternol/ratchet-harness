import { existsSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { SliceSandbox } from "../../src/execution/slice-sandbox.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const sandboxIn = (root: string) =>
	new SliceSandbox({
		repoRoot: root,
		writable: ["src/**"],
		oracles: ["tests/login.spec.ts"],
		oneWayDoors: [],
	});

it("does not write through a linked folder", () => {
	const [root, outside] = [aRepo(), aRepo()];
	symlinkSync(outside, join(root, "src"));
	sandboxIn(root).write("src/a.ts", "new");
	expect(existsSync(join(outside, "a.ts"))).toBe(false);
});

it("does not write through a link to a test", () => {
	const root = aRepo();
	putFile(root, "tests/login.spec.ts", "the test");
	putFile(root, "src/b.ts", "");
	symlinkSync("../tests/login.spec.ts", join(root, "src/a.ts"));
	sandboxIn(root).write("src/a.ts", "new");
	expect(readFileSync(join(root, "tests/login.spec.ts"), "utf8")).toBe(
		"the test",
	);
});

it("does not write through a link to nothing", () => {
	const [root, outside] = [aRepo(), aRepo()];
	putFile(root, "src/b.ts", "");
	symlinkSync(join(outside, "made.ts"), join(root, "src/a.ts"));
	sandboxIn(root).write("src/a.ts", "new");
	expect(existsSync(join(outside, "made.ts"))).toBe(false);
});

it("says that the link was refused", () => {
	const root = aRepo();
	putFile(root, "src/b.ts", "");
	symlinkSync("b.ts", join(root, "src/a.ts"));
	expect(sandboxIn(root).write("src/a.ts", "new")).toEqual({
		ok: false,
		reason: expect.stringContaining("src/a.ts"),
	});
});

it("does not read through a link", () => {
	const [root, outside] = [aRepo(), aRepo()];
	putFile(outside, "secret.txt", "secret");
	putFile(root, "src/b.ts", "");
	symlinkSync(join(outside, "secret.txt"), join(root, "src/a.ts"));
	expect(sandboxIn(root).read("src/a.ts").ok).toBe(false);
});

it("works in a repo that is itself reached by a link", () => {
	const [root, elsewhere] = [aRepo(), aRepo()];
	symlinkSync(root, join(elsewhere, "repo"));
	expect(sandboxIn(join(elsewhere, "repo")).write("src/a.ts", "new")).toEqual({
		ok: true,
	});
});
