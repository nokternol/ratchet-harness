import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ratchet } from "../../src/cli/ratchet.ts";
import { aPlanningDesk } from "../support/a-planning-desk.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const CONFIG = `const run = async () => ({ passed: true });
export default () => ({ gates: { test: { stage: "test", run } } });
`;
const skillIn = (root: string, agent: string) =>
	readFileSync(join(root, agent, "skills/ratchet/SKILL.md"), "utf8");

it("tells agents about itself, and leaves another's words alone", async () => {
	const { repoRoot, runs } = await aPlanningDesk();
	putFile(repoRoot, ".agents/skills/ratchet/SKILL.md", "mine");
	await runs("init");
	expect(skillIn(repoRoot, ".claude")).toContain("Run `ratchet`");
	expect(skillIn(repoRoot, ".agents")).toBe("mine");
});

it("says that all is in place", async () => {
	const { repoRoot, runs } = await aPlanningDesk();
	putFile(repoRoot, "ratchet.config.ts", CONFIG);
	const { exitCode, text } = await runs("init");
	expect([exitCode, text.includes("strong reviews the plans")]).toEqual([
		0,
		true,
	]);
});

it("leads the agent through a list of models when there is none", async () => {
	const { place, repoRoot } = await aPlanningDesk();
	putFile(repoRoot, "ratchet.config.ts", CONFIG);
	const modelList = join(aRepo(), "models.json");
	const { exitCode, text } = await ratchet(["init"], { ...place, modelList });
	expect(exitCode).toBe(1);
	expect(text).toMatch(
		/1\. .*Ask the owner which models.*Then run: ratchet init/s,
	);
});

it("names what the project's checks need", async () => {
	const { repoRoot, runs } = await aPlanningDesk();
	putFile(repoRoot, "tsconfig.json", "{}");
	expect((await runs("init")).text).toMatch(/1\. Add.*tsc.*vitest/s);
});

it("says so in a folder that git does not know", async () => {
	const { place } = await aPlanningDesk();
	const { text } = await ratchet(["init"], { ...place, repoRoot: aRepo() });
	expect(text).toContain("not the root of a git project");
});
