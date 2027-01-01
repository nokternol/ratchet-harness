import { expect, it } from "vitest";
import { lintGate } from "../../src/packs/typescript/lint-gate.ts";
import { aSetup, aTool } from "../support/a-gate.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const argsFor = async (scope: Parameters<typeof aSetup>[0]) => {
	const { runTool, commands } = aTool({ stdout: '{ "diagnostics": [] }' });
	await lintGate(aSetup({ runTool, ...scope })).run("/repo", []);
	return commands.map(({ tool, args }) => [tool, ...args].join(" "));
};
const report = (severity: string, ...paths: string[]) =>
	JSON.stringify({
		diagnostics: (paths.length > 0 ? paths : ["src/a.ts"]).map((path) => ({
			severity,
			category: "lint/x",
			message: "Bad.",
			location: { path, start: { line: 1 } },
			advices: [],
		})),
	});

it("mends and checks only the changed files while retrying", async () => {
	expect(
		await argsFor({
			scope: { kind: "changed", files: ["src/a.ts", "src/b.ts"] },
		}),
	).toEqual([
		"/repo/node_modules/.bin/biome check --write --reporter=json --no-errors-on-unmatched src/a.ts src/b.ts",
	]);
});

it("checks the whole project, changing nothing, before a slice passes", async () => {
	expect(await argsFor({ scope: { kind: "all" } })).toEqual([
		"/repo/node_modules/.bin/biome check --reporter=json",
	]);
});

it("fails with the lint errors", async () => {
	const { runTool } = aTool({ exitCode: 1, stdout: report("error") });
	expect(await lintGate(aSetup({ runTool })).run("/repo", [])).toMatchObject({
		passed: false,
		packet: { stage: "lint", items: [{ file: "src/a.ts", code: "lint/x" }] },
	});
});

it("passes a run that ends well with only warnings", async () => {
	const { runTool } = aTool({ exitCode: 0, stdout: report("warning") });
	expect(await lintGate(aSetup({ runTool })).run("/repo", [])).toEqual({
		passed: true,
	});
});

it("does not judge a project by the harness's own plan files", async () => {
	const found = report("error", ".plans/a/manifest.json", "plans/a.md");
	const { runTool } = aTool({ exitCode: 1, stdout: found });
	expect(await lintGate(aSetup({ runTool })).run("/repo", [])).toEqual({
		passed: true,
	});
});

it("shows only the project's own faults when there are both", async () => {
	const found = report("error", ".plans/a/manifest.json", "src/a.ts");
	const { runTool } = aTool({ exitCode: 1, stdout: found });
	expect(await lintGate(aSetup({ runTool })).run("/repo", [])).toMatchObject({
		packet: { total_count: 1, items: [{ file: "src/a.ts" }] },
	});
});

it("calls biome broken when its report changes shape", async () => {
	const { runTool } = aTool({ exitCode: 0, stdout: '{ "issues": [] }' });
	await expect(lintGate(aSetup({ runTool })).run("/repo", [])).rejects.toThrow(
		"biome: its report cannot be read",
	);
});

const brokenImport = async (scope: Parameters<typeof aSetup>[0]) => {
	const root = aRepo();
	putFile(root, ".dependency-cruiser.json", "{}");
	putFile(root, "src/a.ts", "");
	const rule = { severity: "error", name: "deep-modules" };
	const violations = [{ from: "src/a.ts", to: "src/b/c.ts", rule }];
	const { runTool } = aTool({
		stdout: JSON.stringify({ diagnostics: [], summary: { violations } }),
	});
	return lintGate(aSetup({ runTool, ...scope })).run(root, []);
};

it("fails a project that breaks its own import rules", async () => {
	expect(await brokenImport({ scope: { kind: "all" } })).toMatchObject({
		packet: { items: [{ file: "src/a.ts", code: "deep-modules" }] },
	});
});

it("leaves another file's broken import for the last check", async () => {
	expect(
		await brokenImport({ scope: { kind: "changed", files: ["src/z.ts"] } }),
	).toEqual({ passed: true });
});

it("does not judge a project by tests whose slices are not built yet", async () => {
	const found = report("error", "tests/a.spec.ts");
	const { runTool } = aTool({ exitCode: 1, stdout: found });
	const setup = aSetup({ runTool, pendingOracles: ["tests/a.spec.ts"] });
	expect(await lintGate(setup).run("/repo", [])).toEqual({ passed: true });
});
