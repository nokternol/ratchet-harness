import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { ComplexityGrade, LlmClient } from "../../src/core/contracts.ts";
import { type PlanRun, runPlan } from "../../src/execution/run-plan.ts";
import { buildFailurePacket } from "../../src/gates/failure-packet.ts";
import type { PackFor } from "../../src/gates/gate-types.ts";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aFailure } from "../support/a-failure.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { aLockName } from "../support/a-lock.ts";
import { aModel } from "../support/a-model.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";

const TEST = "the page must say hello";

/** A pack whose one gate passes when src/login.ts says hello. */
const helloPack =
	(root: string): PackFor =>
	() => ({
		id: "hello",
		oneWayDoorGlobs: [],
		curator: { curate: async () => ({ paths: [], formatted: "" }) },
		gates: {
			test: {
				stage: "test",
				run: async () => {
					const file = join(root, "src/login.ts");
					const text = existsSync(file) ? readFileSync(file, "utf8") : "";
					if (text.includes("hello")) return { passed: true };
					const failure = aFailure({
						stage: "test",
						message: `expected hello, but it says "${text}"`,
					});
					return {
						passed: false,
						packet: buildFailurePacket("test", [failure]),
					};
				},
			},
		},
	});

const setUp = (
	replies: readonly string[],
	complexity: ComplexityGrade = "T1_MECHANICAL",
	models?: readonly LlmClient[],
) => {
	const root = aGitRepo({
		"tests/login.spec.ts": TEST,
		".gitignore": ".env\n",
		".env": "hunter2",
	});
	const slice = aSlice({ id: "login", complexity });
	const model = aModel(...replies);
	const run: PlanRun = {
		plan: aPlan({
			slices: [{ ...slice, harness: { ...slice.harness, gates: ["test"] } }],
		}),
		repoRoot: root,
		packFor: helloPack(root),
		runTool: toolRunner(10_000),
		lockName: aLockName(),
		modelsFor: () => models ?? [model],
		triageModel: aModel(),
	};
	return { root, model, run };
};
const files = (path: string, content: string) =>
	JSON.stringify({ files: [{ path, content }] });

it("lets a model with no tools fail once, then pass", async () => {
	const { run } = setUp([
		files("src/login.ts", "goodbye"),
		files("src/login.ts", "hello"),
	]);
	expect(await runPlan(run)).toEqual([
		{ id: "login", outcome: { status: "PASSED" } },
	]);
});

it("gives the model just the failure to mend", async () => {
	const { run, model } = setUp([
		files("src/login.ts", "goodbye"),
		files("src/login.ts", "hello"),
	]);
	await runPlan(run);
	expect(model.asked[1]?.user).toContain(
		'expected hello, but it says "goodbye"',
	);
});

it("does not let the model change the test that judges it", async () => {
	const { run, root } = setUp([
		files("tests/login.spec.ts", "anything will do"),
		files("src/login.ts", "hello"),
	]);
	await runPlan(run);
	expect(readFileSync(join(root, "tests/login.spec.ts"), "utf8")).toBe(TEST);
});

it("tells the model that it may not change the test", async () => {
	const { run, model } = setUp([
		files("tests/login.spec.ts", "anything will do"),
		files("src/login.ts", "hello"),
	]);
	await runPlan(run);
	expect(model.asked[1]?.user).toMatch(/tests\/login\.spec\.ts is a test/);
});

it("never shows a model a file that git ignores", async () => {
	const { run, model } = setUp(
		[
			JSON.stringify({ tool: "list" }),
			JSON.stringify({ tool: "read", path: ".env" }),
			JSON.stringify({ tool: "write", path: "src/login.ts", content: "hello" }),
			JSON.stringify({ tool: "finish" }),
		],
		"T3_ARCHITECTURAL",
	);
	await runPlan(run);
	expect(model.asked.at(-1)?.user).not.toContain("hunter2");
});

it("refuses a plan that no listed model may build", async () => {
	const { run } = setUp([], "T1_MECHANICAL", []);
	await expect(runPlan(run)).rejects.toThrow(/login/);
});

const lookingAt = async (
	complexity: ComplexityGrade,
	...steps: readonly object[]
) => {
	const { run, model } = setUp(
		[
			...steps,
			{ tool: "write", path: "src/login.ts", content: "hello" },
			{ tool: "finish" },
		].map((step) => JSON.stringify(step)),
		complexity,
	);
	await runPlan(run);
	return model.asked.at(-1)?.user;
};
const theTest = `tests/login.spec.ts\n${TEST}`;

it.each(["T2_INTEGRATION", "T3_ARCHITECTURAL"] as const)(
	"lets a %s model read its test",
	async (grade) => {
		const step = { tool: "read", path: "tests/login.spec.ts" };
		expect((await lookingAt(grade, step))?.split(theTest).length).toBe(
			((await lookingAt(grade))?.split(theTest).length ?? 0) + 1,
		);
	},
);

it("lets a T2 model read back what it may write", async () => {
	const seen = await lookingAt(
		"T2_INTEGRATION",
		{ tool: "write", path: "src/login.ts", content: "draft" },
		{ tool: "read", path: "src/login.ts" },
	);
	expect(seen).toContain("src/login.ts\ndraft");
});

it("does not let a T2 model read the rest of the repo", async () => {
	expect(
		await lookingAt("T2_INTEGRATION", { tool: "read", path: ".gitignore" }),
	).toContain("You may not read .gitignore");
});

it("lets a T3 model read any file that git knows", async () => {
	expect(
		await lookingAt("T3_ARCHITECTURAL", { tool: "read", path: ".gitignore" }),
	).toContain(".gitignore\n.env");
});

it("lists the repo for a T3 model, one file on each line", async () => {
	expect(await lookingAt("T3_ARCHITECTURAL", { tool: "list" })).toContain(
		".gitignore\ntests/login.spec.ts",
	);
});

it("stops when git cannot list the repo", async () => {
	const { run } = setUp([], "T3_ARCHITECTURAL");
	const runTool = async () => ({ exitCode: 128, stdout: "" });
	await expect(runPlan({ ...run, runTool })).rejects.toThrow(/git/);
});

it("tells of each outcome", async () => {
	const told: string[] = [];
	const { run } = setUp([files("src/login.ts", "hello")]);
	await runPlan({
		...run,
		onOutcome: (id, { status }) => told.push(`${id} ${status}`),
	});
	expect(told).toEqual(["login PASSED"]);
});

/** Builds login, which writes src/login.ts, then logout, and gives what the model was told of logout. */
const toldOfTheSecond = async (needs: readonly string[]) => {
	const model = aModel(
		files("src/login.ts", "hello from login"),
		files("src/logout.ts", "nothing"),
	);
	const { run } = setUp([], "T1_MECHANICAL", [model]);
	const [login] = run.plan.slices;
	const logout = aSlice({ id: "logout", needs });
	if (!login) throw new Error("the plan has no slices");
	await runPlan({
		...run,
		plan: aPlan({
			slices: [
				login,
				{ ...logout, harness: { ...logout.harness, gates: ["lint"] } },
			],
		}),
		packFor: (setup) => {
			const pack = helloPack(run.repoRoot)(setup);
			const { test } = pack.gates;
			if (!test) return pack;
			const failure = aFailure({ stage: "lint", file: "src/logout.ts" });
			const packet = buildFailurePacket("lint", [failure]);
			const lint = {
				stage: "lint" as const,
				run: async () => ({ passed: false as const, packet }),
			};
			return { ...pack, gates: { test, lint } };
		},
	});
	return model.asked[1]?.user;
};

it("shows a slice what the slices it needs have built", async () => {
	expect(await toldOfTheSecond(["login"])).toContain("hello from login");
});

it("does not show a slice what it has no need of", async () => {
	expect(await toldOfTheSecond([])).not.toContain("hello from login");
});

it("builds nothing for a slice whose tests could not be put in place", async () => {
	const { run, model } = setUp([files("src/login.ts", "hello")]);
	const report = await runPlan({
		...run,
		prepare: async () => ({ ok: false, problem: "no test was written" }),
	});
	expect({ report, asked: model.asked.length }).toEqual({
		report: [
			{
				id: "login",
				outcome: { status: "STOPPED", reason: "no test was written" },
			},
		],
		asked: 0,
	});
});

const GAP = "tests/login.gaps.spec.ts";

/** Mutants survive until a test is added, and that test asks for a shout. */
const shoutPack =
	(root: string): PackFor =>
	(setup) => {
		const failed = (stage: "test" | "mutation") => ({
			passed: false as const,
			packet: buildFailurePacket(stage, [aFailure({ stage })]),
		});
		const isAdded = () => existsSync(join(root, GAP));
		const text = () => readFileSync(join(root, "src/login.ts"), "utf8");
		const { gates, ...rest } = helloPack(root)(setup);
		return {
			...rest,
			gates: {
				test: {
					stage: "test",
					run: async (...args) => {
						const result = await gates.test?.run(...args);
						if (!result?.passed) return result ?? failed("test");
						return isAdded() && !text().includes("!") ? failed("test") : result;
					},
				},
				mutation: {
					stage: "mutation",
					run: async () => (isAdded() ? { passed: true } : failed("mutation")),
				},
			},
		};
	};

const closingAGap = async (lastWords: string) => {
	const added: string[] = [];
	const { run, model, root } = setUp(
		[
			{ tool: "write", path: "src/login.ts", content: "hello" },
			{ tool: "finish" },
			{ tool: "read", path: GAP },
			{ tool: "write", path: "src/login.ts", content: lastWords },
			{ tool: "finish" },
		].map((step) => JSON.stringify(step)),
		"T3_ARCHITECTURAL",
	);
	const [slice] = run.plan.slices;
	if (!slice) throw new Error("There is no slice");
	const [report] = await runPlan({
		...run,
		plan: aPlan({
			slices: [
				{
					...slice,
					harness: { ...slice.harness, gates: ["test", "mutation"] },
				},
			],
		}),
		packFor: shoutPack(root),
		addTests: async () => {
			writeFileSync(join(root, GAP), "it must shout");
			return GAP;
		},
		onTestsAdded: (_, files) => added.push(...files),
	});
	const isLeft = existsSync(join(root, GAP));
	return { report, added, isLeft, seen: model.asked[3]?.user };
};

it("has the builder mend the fault that an added test shows", async () => {
	const { report, added } = await closingAGap("hello!");
	expect({ status: report?.outcome.status, added }).toEqual({
		status: "PASSED",
		added: [GAP],
	});
});

it("lets the builder read an added test", async () => {
	const { seen } = await closingAGap("hello!");
	expect(seen).not.toContain(`You may not read ${GAP}`);
});

it("leaves no added test behind when the slice is not built", async () => {
	const { report, isLeft } = await closingAGap("still quiet");
	expect({ status: report?.outcome.status, isLeft }).toEqual({
		status: "STOPPED",
		isLeft: false,
	});
});

it("asks no model when the project is at fault before the work starts", async () => {
	const { root, run, model } = setUp([files("src/login.ts", "hello")]);
	writeFileSync(join(root, "package.json"), "{}");
	const failure = aFailure({
		stage: "lint",
		file: "package.json",
		message: "Not formatted",
	});
	const packFor: PackFor = (setup) => {
		const pack = run.packFor(setup) as ReturnType<PackFor>;
		const lint = async () => ({
			passed: false as const,
			packet: buildFailurePacket("lint", [failure]),
		});
		return {
			...pack,
			checks: [{ stage: "lint", run: lint }],
			gates: { test: { stage: "test", run: async () => ({ passed: true }) } },
		};
	};
	await expect(runPlan({ ...run, packFor })).rejects.toThrow("package.json");
	expect(model.asked).toEqual([]);
});
