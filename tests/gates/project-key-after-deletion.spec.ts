import { rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { projectKey } from "../../src/gates/project-key.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aGitRepo, stageAll } from "../support/a-git-repo.ts";
import { putFile } from "../support/a-repo.ts";

it("gives a new key when another file is edited after a deletion", async () => {
	const root = aGitRepo({ "src/a.ts": "one", "src/b.ts": "two" });
	stageAll(root);
	rmSync(join(root, "src/a.ts"));
	const before = await projectKey(toolRunner(10_000), root, {});
	putFile(root, "src/b.ts", "three");
	expect(await projectKey(toolRunner(10_000), root, {})).not.toBe(before);
});
