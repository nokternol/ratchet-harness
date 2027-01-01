import { join } from "node:path";
import { expect, it } from "vitest";
import { run } from "../../src/cli/run.ts";
import { writePlan } from "../../src/compiler/index.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { aLockName } from "../support/a-lock.ts";
import { aModelServer } from "../support/a-model-server.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const CONTRACTS = {
	run: ["sh", "-c", "! grep -n shout src/login.ts"],
	failure: "^(?<line>\\d+):(?<message>.+)$",
};

/** A project in no known language, whose model always writes this. */
const building = async (
	writes: string,
	settings: object = {},
	modelSettings: object = {},
) => {
	const repoRoot = aGitRepo({
		"ratchet.json": JSON.stringify({
			checks: {
				test: { run: ["sh", "-c", "grep -q hello src/login.ts"] },
				contracts: CONTRACTS,
			},
			...settings,
		}),
		"tests/login.spec.ts": "it must say hello",
	});
	const slice = aSlice({ id: "login" });
	writePlan(repoRoot, aPlan({ plan_id: "accounts", slices: [slice] }));
	const content = JSON.stringify({
		files: [{ path: "src/login.ts", content: writes }],
	});
	const { url, asked } = await aModelServer({
		body: JSON.stringify({
			choices: [{ message: { content }, finish_reason: "stop" }],
		}),
	});
	const home = aRepo();
	const model = { name: "own", via: "openai", url, model: "m", starts: "T3" };
	putFile(
		home,
		"models.json",
		JSON.stringify([{ ...model, ...modelSettings }]),
	);
	const ending = await run(
		"accounts",
		{
			repoRoot,
			cacheFolder: home,
			lockName: aLockName(),
			timeoutMs: 10_000,
			modelList: join(home, "models.json"),
			env: {},
		},
		() => {},
	);
	return { ending, asked: asked.map((one) => JSON.stringify(one)) };
};

it("builds in a language it has never heard of", async () => {
	expect((await building("hello")).ending.exitCode).toBe(0);
});

it("passes nothing that fails a project's own check, and shows the model why", async () => {
	const { ending, asked } = await building("hello shout");
	expect(ending.exitCode).toBe(1);
	expect(asked[1]).toContain("Failures from contracts");
});

it("gives a model the project's advice and its own, when they fit", async () => {
	const { asked } = await building(
		"hello shout",
		{
			advice: [
				{ check: "contracts", contains: "shout", say: "Speak softly" },
				{ check: "lint", say: "Never sent" },
			],
		},
		{ advice: [{ say: "Reply with whole files" }] },
	);
	expect([
		asked[0]?.includes("Reply with whole files"),
		asked[0]?.includes("Speak softly"),
		asked[1]?.includes("Speak softly"),
		asked.some((one) => one.includes("Never sent")),
	]).toEqual([true, false, true, false]);
});

it("holds a model to the project's own number of tries", async () => {
	const { asked } = await building("goodbye", {
		tries: { T1: 1, T2: 1, T3: 1 },
	});
	/** The look back quotes what was sent. */
	const builds = asked.filter(
		(one) =>
			one.includes("You do one small piece") &&
			!one.includes("Look back at the log"),
	);
	expect(builds).toHaveLength(1);
});

it("asks no model to write what the project protects", async () => {
	const { ending, asked } = await building("hello", { protects: ["src/**"] });
	expect([ending.exitCode, asked]).toEqual([2, []]);
	expect(ending.text).toContain("protects src/login.ts");
});
