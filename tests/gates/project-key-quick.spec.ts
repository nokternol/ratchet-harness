import { expect, it } from "vitest";
import type { RunTool } from "../../src/gates/gate-types.ts";
import { projectKey } from "../../src/gates/project-key.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aGitRepo } from "../support/a-git-repo.ts";

/** How many programs it takes to make the key of a project with this many files. */
const programsFor = async (count: number): Promise<number> => {
	const names = Array.from({ length: count }, (_, at) => `src/${at}.ts`);
	const root = aGitRepo(Object.fromEntries(names.map((name) => [name, name])));
	let programs = 0;
	const runTool: RunTool = (command) => {
		programs++;
		return toolRunner(10_000)(command);
	};
	await projectKey(runTool, root, {});
	return programs;
};

it("starts as many programs for 30 files as for one", async () => {
	expect(await programsFor(30)).toBe(await programsFor(1));
});
