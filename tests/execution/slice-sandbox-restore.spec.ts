import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { SliceSandbox } from "../../src/execution/slice-sandbox.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const setUp = () => {
	const root = aRepo();
	putFile(root, "src/a.ts", "first");
	const sandbox = new SliceSandbox({
		repoRoot: root,
		writable: ["src/**"],
		oracles: [],
		oneWayDoors: [],
	});
	return { root, sandbox };
};

it("puts back the text from before the slice", () => {
	const { root, sandbox } = setUp();
	sandbox.write("src/a.ts", "second");
	sandbox.write("src/a.ts", "third");
	sandbox.restore();
	expect(readFileSync(join(root, "src/a.ts"), "utf8")).toBe("first");
});

it("removes a file the slice made", () => {
	const { root, sandbox } = setUp();
	sandbox.write("src/new.ts", "one");
	sandbox.write("src/new.ts", "two");
	sandbox.restore();
	expect(existsSync(join(root, "src/new.ts"))).toBe(false);
});

it("lists each change once, from before the slice to now", () => {
	const { sandbox } = setUp();
	sandbox.write("src/a.ts", "second");
	sandbox.write("src/a.ts", "third");
	sandbox.write("src/new.ts", "one");
	expect(sandbox.changes()).toEqual([
		{ path: "src/a.ts", before: "first", after: "third" },
		{ path: "src/new.ts", before: undefined, after: "one" },
	]);
});

it("has no changes once it is restored", () => {
	const { sandbox } = setUp();
	sandbox.write("src/a.ts", "second");
	sandbox.restore();
	expect(sandbox.changes()).toEqual([]);
});

it("does not count a refused write", () => {
	const { sandbox } = setUp();
	sandbox.write("tests/a.ts", "no");
	expect(sandbox.changes()).toEqual([]);
});

it("says so when a file cannot be put back", () => {
	const { root, sandbox } = setUp();
	sandbox.write("src/a.ts", "second");
	rmSync(join(root, "src/a.ts"));
	mkdirSync(join(root, "src/a.ts"));
	expect(() => sandbox.restore()).toThrow(/src\/a\.ts/);
});

it("gives a list of changes that later writes leave alone", () => {
	const { sandbox } = setUp();
	const changes = sandbox.changes();
	sandbox.write("src/a.ts", "second");
	expect(changes).toEqual([]);
});
