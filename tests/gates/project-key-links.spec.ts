import { rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { projectKey } from "../../src/gates/project-key.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { putFile } from "../support/a-repo.ts";

const files = { "src/a.ts": "one", "one/a.txt": "same", "two/a.txt": "same" };
const keyOf = (root: string) => projectKey(toolRunner(10_000), root, {});

/** A project in which "link" leads to this place. */
const aRepoLinkingTo = (target: string): string => {
	const root = aGitRepo(files);
	symlinkSync(target, join(root, "link"));
	return root;
};

it.each([
	{ target: "one", kind: "a folder" },
	{ target: "nowhere", kind: "nothing" },
])(
	"gives the same key again when a link leads to $kind",
	async ({ target }) => {
		const root = aRepoLinkingTo(target);
		expect(await keyOf(root)).toBe(await keyOf(root));
	},
);

it("changes when a link to a folder leads to another", async () => {
	const root = aRepoLinkingTo("one");
	const before = await keyOf(root);
	rmSync(join(root, "link"));
	symlinkSync("two", join(root, "link"));
	expect(await keyOf(root)).not.toBe(before);
});

it("changes when a file beside a link to a folder is edited", async () => {
	const root = aRepoLinkingTo("one");
	const before = await keyOf(root);
	putFile(root, "src/a.ts", "two");
	expect(await keyOf(root)).not.toBe(before);
});

it("changes when the file that a link leads to is edited", async () => {
	const root = aRepoLinkingTo("src/a.ts");
	const before = await keyOf(root);
	putFile(root, "src/a.ts", "two");
	expect(await keyOf(root)).not.toBe(before);
});
