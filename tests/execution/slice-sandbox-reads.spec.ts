import { join } from "node:path";
import { expect, it } from "vitest";
import { SliceSandbox } from "../../src/execution/slice-sandbox.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const sandboxIn = (root: string) =>
	new SliceSandbox({
		repoRoot: root,
		writable: [],
		oracles: [],
		oneWayDoors: [],
	});

it("gives the text of a file it may not write", () => {
	const root = aRepo();
	putFile(root, "src/a.ts", "text");
	expect(sandboxIn(root).read("src/a.ts")).toEqual({ ok: true, text: "text" });
});

it.each(["src/none.ts", "src", "../a.ts", "/etc/hostname", ".git/config"])(
	"does not read %s",
	(path) => {
		const root = aRepo();
		putFile(root, "src/a.ts", "text");
		putFile(root, ".git/config", "secret");
		expect(sandboxIn(root).read(path)).toEqual({
			ok: false,
			reason: expect.stringContaining(path),
		});
	},
);

it("does not read a file that is there, but outside the repo", () => {
	const outer = aRepo();
	putFile(outer, "secret.txt", "secret");
	putFile(outer, "repo/a.ts", "");
	expect(sandboxIn(join(outer, "repo")).read("../secret.txt").ok).toBe(false);
});
