import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { run } from "../../src/cli/run.ts";
import type { ExecutionPlan } from "../../src/core/contracts.ts";
import { TRIAGE_PROMPT } from "../../src/ratchet/triage-prompt.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { aLockName } from "../support/a-lock.ts";
import { aModelServer } from "../support/a-model-server.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";
import { aRepo, putFile, putPlan } from "../support/a-repo.ts";

/** A project whose one gate passes once src/<slice>.ts says hello, for each slice whose test is not pending. */
const CONFIG = `
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
const run = async (root: string, oracles: string[]) => {
	const failed = oracles.map((path) => path.replace("tests/", "src/").replace(".spec", "")).find((path) =>
		!existsSync(join(root, path)) || !readFileSync(join(root, path), "utf8").includes("hello"));
	if (!failed) return { passed: true };
	const item = { stage: "test", file: failed, code: "T", message: "it must say hello" };
	return { passed: false, packet: { stage: "test", fingerprint: failed.padEnd(16, "0"), total_count: 1, truncated_count: 0, items: [item] } };
};
const gate = (stage: string) => ({ stage, run: async (root: string, oracles: string[]) => stage === "test" ? run(root, oracles) : { passed: true } });
export default () => ({
	id: "hello",
	oneWayDoorGlobs: [],
	curator: { curate: async () => ({ paths: [], formatted: "" }) },
	gates: { build: gate("build"), lint: gate("lint"), test: gate("test") },
});
`;

/** A repo that holds this plan, and a user whose one model always writes this in src/login.ts. */
const setUp = async ({
	plan = aPlan({ slices: [aSlice({ id: "login" })] }),
	writes = "hello",
	starts = "T3",
	config = CONFIG,
	stronger = [],
}: {
	plan?: ExecutionPlan;
	writes?: string;
	starts?: string;
	config?: string;
	/** Models listed after the first. */
	stronger?: readonly object[];
} = {}) => {
	const repoRoot = aGitRepo({ "ratchet.config.ts": config });
	putPlan(repoRoot, plan);
	for (const { harness } of plan.slices)
		for (const path of harness.readonly_oracle_paths)
			putFile(repoRoot, path, "it must say hello");
	const content = JSON.stringify({
		files: [{ path: "src/login.ts", content: writes }],
	});
	const { url, asked } = await aModelServer({
		body: JSON.stringify({
			choices: [{ message: { content }, finish_reason: "stop" }],
		}),
	});
	const home = aRepo();
	const model = { name: "home", via: "openai", url, model: "small", starts };
	putFile(home, "models.json", JSON.stringify([model, ...stronger]));
	const said: string[] = [];
	const place = {
		repoRoot,
		cacheFolder: home,
		lockName: aLockName(),
		timeoutMs: 10_000,
		modelList: join(home, "models.json"),
		env: {},
	};
	const running = (name = "accounts", fresh = false) =>
		run(name, place, (line) => said.push(line), fresh);
	return { repoRoot, home, asked, said, running };
};

it("ends with 0 when every slice passes", async () => {
	const { running } = await setUp();
	expect((await running()).exitCode).toBe(0);
});

it("leaves the model's work in the repo", async () => {
	const { running, repoRoot } = await setUp();
	await running();
	expect(readFileSync(join(repoRoot, "src/login.ts"), "utf8")).toBe("hello");
});

it("ends with 0 when the plan is built already", async () => {
	const { running } = await setUp();
	await running();
	expect((await running()).exitCode).toBe(0);
});

it("ends with 1 when a slice stops", async () => {
	const { running } = await setUp({ writes: "goodbye" });
	expect((await running()).exitCode).toBe(1);
});

it("puts a stopped slice's files back", async () => {
	const { running, repoRoot } = await setUp({ writes: "goodbye" });
	await running();
	expect(existsSync(join(repoRoot, "src/login.ts"))).toBe(false);
});

it("ends with what each part not built needs", async () => {
	const { running, home } = await setUp({
		writes: "goodbye",
		plan: aPlan({
			slices: [
				aSlice({ id: "login" }),
				aSlice({ id: "logout", needs: ["login"] }),
			],
		}),
	});
	const { text } = await running();
	const [total, why, fault, code = "", waiting, investigate] = text.split("\n");
	const folder = code.replace(/^.*: /, "");
	expect([total, why, fault, waiting, investigate]).toEqual([
		expect.stringMatching(/^0 of 2 parts built, \d+s$/),
		expect.stringMatching(/^Not built: login\. ./),
		"  Last fault: 1 fault: test login.ts it must say hello",
		"  Waiting for it: logout",
		expect.stringMatching(/^Investigate .* before you go on/),
	]);
	expect(folder.startsWith(home)).toBe(true);
	expect(readFileSync(join(folder, "src/login.ts"), "utf8")).toBe("goodbye");
});

it("says that a slice passed", async () => {
	const { running, said } = await setUp();
	await running();
	expect(said).toEqual([
		"1 part: 0 done",
		"[1/1] login: home",
		"  1/3 0s passed, 0s in all. 1 done, 0 left",
	]);
});

it("counts what was built already, and says no more of it", async () => {
	const { running, said } = await setUp();
	await running();
	said.length = 0;
	await running();
	expect(said).toEqual(["1 part: 1 done"]);
});

it("sums up how many slices are built", async () => {
	const { running } = await setUp();
	expect((await running()).text).toBe("1 of 1 part built, 0s");
});

const damaged = aPlan({ slices: [aSlice({ id: "login", needs: ["ghost"] })] });

it("refuses a plan with a fault, in words", async () => {
	const { running } = await setUp({ plan: damaged });
	expect(await running()).toEqual({
		exitCode: 2,
		text: expect.stringContaining(
			"login needs ghost, which is not in the plan",
		),
	});
});

it("asks no model about a plan with a fault", async () => {
	const { running, asked } = await setUp({ plan: damaged });
	await running();
	expect(asked).toEqual([]);
});

const harder = aPlan({
	slices: [
		aSlice({
			id: "login",
			signals: { estimated_file_count: 3 },
			complexity: "T2_INTEGRATION",
		}),
	],
});

it("refuses work that no listed model may start", async () => {
	const { running } = await setUp({ plan: harder, starts: "T1" });
	await expect(running()).rejects.toThrow("login");
});

it.each([
	["no name", /id: "hello",/, ""],
	["no list of one-way doors", /oneWayDoorGlobs: .*/, ""],
	[
		"a one-way door that is not a path",
		/oneWayDoorGlobs: .*/,
		"oneWayDoorGlobs: [1],",
	],
	["no curator", /curator: .*/, ""],
])("refuses a project whose settings give %s", async (_, part, instead) => {
	const { running } = await setUp({ config: CONFIG.replace(part, instead) });
	await expect(running()).rejects.toThrow("ratchet.config.ts must give");
});

it("asks the last model listed why another is stuck", async () => {
	const { url, asked } = await aModelServer({ status: 500, body: "busy" });
	const big = { name: "big", via: "openai", url, model: "big", starts: "T3" };
	const { running } = await setUp({ writes: "goodbye", stronger: [big] });
	await running();
	expect(asked[0]).toMatchObject({
		body: { messages: [{ content: TRIAGE_PROMPT }, {}] },
	});
});

it("looks back on a slice that stopped, and says where its log is", async () => {
	const { running, said } = await setUp({ writes: "goodbye" });
	await running();
	const folder = /kept in (.*)$/.exec(said.at(-1) ?? "")?.[1] ?? "";
	const [first = ""] = readFileSync(join(folder, "login.jsonl"), "utf8").split(
		"\n",
	);
	expect(JSON.parse(first)).toMatchObject({
		model: "home",
		sent: expect.stringContaining("it must say hello"),
	});
});

it("builds a slice though its log cannot be kept", async () => {
	const { running, home } = await setUp();
	putFile(home, "runs", "in the way");
	expect((await running()).exitCode).toBe(0);
});

it("says what each try left to mend", async () => {
	const { running, said } = await setUp({ writes: "goodbye" });
	await running();
	expect(said.slice(1, 4)).toEqual([
		"[1/1] login: home",
		"  1/3 0s 1 fault: test login.ts it must say hello",
		"  2/3 0s 1 fault, first as before",
	]);
});

/** The same project, with a note in checks.txt of the tests that each run of the tests was asked for. */
const COUNTED = CONFIG.replace(
	"import { existsSync, readFileSync }",
	"import { appendFileSync, existsSync, readFileSync }",
).replace(
	"const failed = oracles",
	'appendFileSync(join(root, "node_modules/checks.txt"), oracles.join(" ") + "\\n");\n\tconst failed = oracles',
);

/** Two slices that are built, and one that never can be. */
const setUpBuilt = async () => {
	const ids = ["login", "logout", "stuck"];
	const project = await setUp({
		config: COUNTED,
		plan: aPlan({
			slices: ids.map((id) => aSlice({ id })),
		}),
	});
	const { repoRoot, running, said } = project;
	putFile(repoRoot, ".gitignore", "node_modules\n");
	putFile(repoRoot, "node_modules/checks.txt", "");
	putFile(repoRoot, "src/login.ts", "hello");
	putFile(repoRoot, "src/logout.ts", "hello");
	const again = async (fresh = false) => {
		putFile(repoRoot, "node_modules/checks.txt", "");
		said.length = 0;
		await running("accounts", fresh);
		const checks = readFileSync(
			join(repoRoot, "node_modules/checks.txt"),
			"utf8",
		);
		const ofBuilt = checks
			.split("\n")
			.filter((line) => /login|logout/.test(line));
		return { ofBuilt, ready: said.find((line) => /^3 parts/.test(line)) };
	};
	return { ...project, again };
};
const both = "3 parts: 2 done";
const together = "tests/login.spec.ts tests/logout.spec.ts";

it("checks what is built already together, once it has left out what is not", async () => {
	const { again } = await setUpBuilt();
	expect(await again()).toEqual({
		ofBuilt: [`${together} tests/stuck.spec.ts`, together],
		ready: both,
	});
});

it("checks nothing that passed before when nothing has changed, though a slice stopped since", async () => {
	const { again } = await setUpBuilt();
	await again();
	expect(await again()).toEqual({ ofBuilt: [], ready: both });
});

it("does not mind that the tests of a slice that is not built are gone", async () => {
	const { again, repoRoot } = await setUpBuilt();
	await again();
	rmSync(join(repoRoot, "tests/stuck.spec.ts"));
	expect((await again()).ofBuilt).toEqual([]);
});

it.each([
	["a file of a built slice", "src/login.ts", "hello again"],
	["a file that no slice names", "src/other.ts", "new"],
	["a test of a built slice", "tests/login.spec.ts", "say hello twice"],
])("checks again after a change to %s", async (_, path, text) => {
	const { again, repoRoot } = await setUpBuilt();
	await again();
	putFile(repoRoot, path, text);
	expect((await again()).ofBuilt).not.toEqual([]);
});

it("finds what a change has broken", async () => {
	const { again, repoRoot, said } = await setUpBuilt();
	await again();
	putFile(repoRoot, "src/logout.ts", "broken");
	await again();
	expect(said).toContain("  passes already. 1 done, 2 left");
});

it("checks again when told to start afresh", async () => {
	const { again } = await setUpBuilt();
	await again();
	expect((await again(true)).ofBuilt).not.toEqual([]);
});
