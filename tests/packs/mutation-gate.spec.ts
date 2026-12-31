import { existsSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { TimedOutError } from "../../src/gates/index.ts";
import { mutationGate } from "../../src/packs/typescript/mutation-gate.ts";
import { aMutant, aSetup, aTool } from "../support/a-gate.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const aStrykerRepo = (): string => {
	const root = aRepo();
	putFile(root, "node_modules/.bin/stryker", "");
	return root;
};

const changedLines = ["src/a.ts:4-6", "src/b.ts:1-2"];
/** A report in which the tests caught this many of 100 mutants. */
const caught = (count: number) => ({
	"reports/mutation/mutation.json": JSON.stringify({
		files: {
			"src/a.ts": {
				mutants: Array.from({ length: 100 }, (_, index) =>
					aMutant({ status: index < count ? "Killed" : "Survived" }),
				),
			},
		},
	}),
});

it("tests mutants only on the changed lines", async () => {
	const { runTool, commands } = aTool({ writes: caught(100) });
	await mutationGate(aSetup({ runTool, changedLines })).run(aStrykerRepo(), []);
	expect(commands.map(({ args }) => args)).toEqual([
		[
			"run",
			"--incremental",
			"--incrementalFile",
			"node_modules/.cache/ratchet/stryker-incremental.json",
			"--tempDirName",
			".ratchet-mutants",
			"--testRunner",
			"vitest",
			"--concurrency",
			"1",
			"--reporters",
			"json",
			"--mutate",
			"src/a.ts:4-6,src/b.ts:1-2",
		],
	]);
});

it("leaves out links to folders, which Stryker cannot copy", async () => {
	const { runTool, commands } = aTool({ writes: caught(100) });
	const root = aStrykerRepo();
	putFile(root, "courses/one.json", "{}");
	putFile(root, "app/public/icon.svg", "");
	symlinkSync("../../courses", join(root, "app/public/courses"));
	symlinkSync("icon.svg", join(root, "app/public/logo.svg"));
	symlinkSync("../courses", join(root, "node_modules/courses"));
	await mutationGate(aSetup({ runTool, changedLines })).run(root, []);
	expect(commands[0]?.args.slice(-2)).toEqual([
		"--ignorePatterns",
		"/app/public/courses",
	]);
});

it("runs nothing when no line changed", async () => {
	const { runTool, commands } = aTool();
	await mutationGate(aSetup({ runTool })).run(aStrykerRepo(), []);
	expect(commands).toEqual([]);
});

it.each([
	{ score: 79, mutationThreshold: 80, passed: false },
	{ score: 80, mutationThreshold: 80, passed: true },
	{ score: 0, mutationThreshold: undefined, passed: true },
])(
	"gives passed: $passed for a score of $score against $mutationThreshold",
	async ({ score, mutationThreshold, passed }) => {
		const { runTool } = aTool({ writes: caught(score) });
		const gate = mutationGate(
			aSetup({ runTool, changedLines, mutationThreshold }),
		);
		expect((await gate.run(aStrykerRepo(), [])).passed).toBe(passed);
	},
);

it("calls stryker broken when it leaves no report", async () => {
	const { runTool } = aTool({ exitCode: 1 });
	await expect(
		mutationGate(aSetup({ runTool, changedLines })).run(aStrykerRepo(), []),
	).rejects.toThrow("stryker: it gave no report");
});

it("does not blame the code when stryker runs out of time, nor run it again", async () => {
	const runTool = async () => {
		throw new TimedOutError("stryker", "it was stopped after 5 ms");
	};
	const failure = await mutationGate(aSetup({ runTool, changedLines }))
		.run(aStrykerRepo(), [])
		.catch((error: unknown) => error);
	expect([failure instanceof TimedOutError, String(failure)]).toEqual([
		false,
		expect.stringContaining("ran out of time, though the code passed"),
	]);
});

it("passes when no line changed", async () => {
	expect(await mutationGate(aSetup()).run(aStrykerRepo(), [])).toEqual({
		passed: true,
	});
});

it("fails with the mutants no test caught", async () => {
	const { runTool } = aTool({ writes: caught(99) });
	const gate = mutationGate(
		aSetup({ runTool, changedLines, mutationThreshold: 100 }),
	);
	expect(await gate.run(aStrykerRepo(), [])).toMatchObject({
		packet: { stage: "mutation", items: [{ file: "src/a.ts", line: 4 }] },
	});
});

it("runs the project's own Stryker", async () => {
	const { runTool, commands } = aTool({ writes: caught(100) });
	await mutationGate(aSetup({ runTool, changedLines })).run(aStrykerRepo(), []);
	expect(commands[0]?.tool).toMatch(/\/node_modules\/\.bin\/stryker$/);
});

it("leaves no report behind in the project", async () => {
	const { runTool } = aTool({ writes: caught(100) });
	const root = aStrykerRepo();
	await mutationGate(aSetup({ runTool, changedLines })).run(root, []);
	expect(existsSync(join(root, "reports"))).toBe(false);
});

it("leaves out changed files that are not code", async () => {
	const { runTool, commands } = aTool({ writes: caught(100) });
	const lines = ["package.json:1-3", "src/a.ts:4-6", "src/b.d.ts:1-2"];
	await mutationGate(aSetup({ runTool, changedLines: lines })).run(
		aStrykerRepo(),
		[],
	);
	expect(commands[0]?.args.at(-1)).toBe("src/a.ts:4-6");
});

it("says so when no test imports the changed code", async () => {
	const { runTool } = aTool({
		exitCode: 1,
		stdout: "ERROR No tests were executed.",
	});
	await expect(
		mutationGate(aSetup({ runTool, changedLines })).run(aStrykerRepo(), []),
	).rejects.toThrow("no test imports the changed code");
});

it("leaves no copies of the project behind when the tool fails", async () => {
	const root = aStrykerRepo();
	const { runTool } = aTool({
		exitCode: 1,
		writes: { ".ratchet-mutants/sandbox-1/biome.json": "{}" },
	});
	await mutationGate(aSetup({ runTool, changedLines }))
		.run(root, [])
		.catch(() => undefined);
	expect(existsSync(join(root, ".ratchet-mutants"))).toBe(false);
});

it("says what the tool printed when it gives no report", async () => {
	const { runTool } = aTool({
		exitCode: 1,
		stdout: "12:00 INFO Starting\n12:01 ERROR Stryker The first run failed.",
	});
	await expect(
		mutationGate(aSetup({ runTool, changedLines })).run(aStrykerRepo(), []),
	).rejects.toThrow("The first run failed.");
});
