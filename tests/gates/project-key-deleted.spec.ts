import { rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { RunTool } from "../../src/gates/gate-types.ts";
import { projectKey } from "../../src/gates/project-key.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aGitRepo, stageAll } from "../support/a-git-repo.ts";

it("gives a new key once a tracked file is deleted", async () => {
	const root = aGitRepo({ "src/a.ts": "one", "src/b.ts": "two" });
	stageAll(root);
	const before = await projectKey(toolRunner(10_000), root, {});
	rmSync(join(root, "src/a.ts"));
	expect(await projectKey(toolRunner(10_000), root, {})).not.toBe(before);
});

it("gives no key when git cannot read the files", async () => {
	const root = aGitRepo({ "src/a.ts": "one" });
	const runTool: RunTool = async (command) =>
		command.args[0] === "hash-object"
			? { exitCode: 128, stdout: "" }
			: toolRunner(10_000)(command);
	await expect(projectKey(runTool, root, {})).rejects.toThrow(
		"git: it could not hash the files",
	);
});
