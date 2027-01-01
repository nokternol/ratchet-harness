import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import { replay } from "../../src/cli/replay.ts";
import { run } from "../../src/cli/run.ts";
import { writePlan } from "../../src/compiler/index.ts";
import { aLockName } from "../support/a-lock.ts";
import { aModelServer } from "../support/a-model-server.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";
import { aProject } from "../support/a-project.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const WORDS = `# Ask
Add up my times

# Contract
## src/history.ts
\`\`\`ts
export declare const total: (minutes: readonly number[]) => number;
\`\`\`
# Tests
## tests/history.spec.ts
Judges: src/history.ts
### adds the times
- Given: nothing else
- Then: \`expect(total([90, 30])).toBe(120)\`
`;
const testSaying = (sum: number) =>
	`import { expect, it } from "vitest";\nimport { total } from "../src/history.js";\n\nit("adds the times", () => {\n\texpect(total([90, 30])).toBe(${sum});\n});\n`;
const CODE =
	"export const total = (minutes: readonly number[]): number =>\n\tminutes.reduce((sum, one) => sum + one, 0);\n";

const aServerSaying = (reply: unknown) =>
	aModelServer({
		body: JSON.stringify({
			choices: [
				{ message: { content: JSON.stringify(reply) }, finish_reason: "stop" },
			],
		}),
	});

/** The strongest model is also the judge. */
const isLookBack = (asked: unknown): boolean =>
	JSON.stringify(asked).includes("Look back at the log");

/** Runs a plan whose test is only listed, with one model that writes the test and a cheaper one that writes the code. */
const running = async (
	sum: number,
	harm: string | null = null,
	files: Readonly<Record<string, string>> = {},
	code = CODE,
) => {
	const repoRoot = aProject({ ".gitignore": "node_modules\n", ...files });
	execFileSync("git", ["init", "-q"], { cwd: repoRoot });
	const slice = aSlice({
		id: "history",
		complexity: harm ? "T3_ARCHITECTURAL" : "T1_MECHANICAL",
		signals: { harm_past_checks: harm },
	});
	writePlan(repoRoot, aPlan({ slices: [slice] }), { words: WORDS });
	const builder = await aServerSaying({
		files: [{ path: "src/history.ts", content: code }],
	});
	const writer = await aServerSaying({ content: testSaying(sum) });
	const home = aRepo();
	const entry = (name: string, url: string, starts: string) => ({
		...{ name, url, starts, via: "openai", model: name },
	});
	putFile(
		home,
		"models.json",
		JSON.stringify([
			entry("builder", builder.url, "T1"),
			entry("writer", writer.url, "T3"),
		]),
	);
	const said: string[] = [];
	const place = {
		repoRoot,
		cacheFolder: home,
		lockName: aLockName(),
		timeoutMs: 60_000,
		modelList: join(home, "models.json"),
		env: {},
	};
	vi.stubEnv("HOME", home);
	onTestFinished(() => {
		vi.unstubAllEnvs();
	});
	const { text } = await run("accounts", place, (line) => said.push(line));
	return { text, said, builder, writer, repoRoot, place };
};

it("builds a slice whose test was only listed", async () => {
	const { text, said } = await running(120);
	expect({ text, said }).toEqual({
		text: expect.stringMatching(/^1 of 1 part built, \d+s$/),
		said: [
			"1 part: 0 done",
			"[1/1] history: builder",
			expect.stringMatching(/^ {2}its tests written, \d+s$/),
			expect.stringMatching(
				/^ {2}1\/3 \d+s passed, \d+s in all\. 1 done, 0 left$/,
			),
		],
	});
}, 60_000);

it("tells the builder what was agreed for a file that is there already", async () => {
	const { builder } = await running(120, null, {
		"src/history.ts":
			"export const total = (_: readonly number[]): number => 0;\n",
	});
	expect(JSON.stringify(builder.asked[0])).toContain(
		"# What was agreed for src/history.ts\\nexport declare const total: (minutes: readonly number[]) => number;",
	);
}, 60_000);

it("builds nothing when the test cannot be written as listed, and looks back on why", async () => {
	const { builder, writer, repoRoot } = await running(121);
	expect({
		builds: builder.asked.length,
		writes: writer.asked.filter((one) => !isLookBack(one)).length,
		looksBack: writer.asked.filter(isLookBack).length,
		test: existsSync(join(repoRoot, "tests/history.spec.ts")),
	}).toEqual({ builds: 0, writes: 3, looksBack: 1, test: false });
}, 60_000);

it("asks no model when a check has no tool", async () => {
	const { text, writer } = await running(120, "It wipes the history");
	expect({ text, asked: writer.asked.length }).toEqual({
		text: expect.stringContaining(
			"stryker with vitest, for the mutation check",
		),
		asked: 0,
	});
});

it("goes on without a check that the project switches off, and says so", async () => {
	const packs = join(import.meta.dirname, "../../src/packs/index.ts");
	const { text } = await running(121, "It wipes the history", {
		"ratchet.config.ts": `import { typescriptPack } from ${JSON.stringify(packs)};\nexport default (setup) => ({ ...typescriptPack(setup), notUsed: ["mutation"] });\n`,
	});
	expect(text).toContain(
		"\nNo mutation check, as this project does without it: history",
	);
}, 60_000);

it("does one step again without touching the project, and reports each call", async () => {
	const { place, repoRoot, builder, writer } = await running(120);
	const code = () => readFileSync(join(repoRoot, "src/history.ts"), "utf8");
	const before = code();
	const said: string[] = [];
	const { exitCode, text } = await replay("accounts", "1", place, (line) =>
		said.push(line),
	);
	expect({
		exitCode,
		asked: [builder.asked.length, writer.asked.length],
	}).toEqual({ exitCode: 0, asked: [2, 2] });
	expect(said).toEqual(
		expect.arrayContaining([
			expect.stringMatching(/ model writer: .*gave \d+ characters$/),
			expect.stringMatching(/ model builder: .*gave \d+ characters$/),
		]),
	);
	expect(text).toMatch(/model writer: 1 calls[\s\S]*no call running/);
	expect(code()).toBe(before);
	const [log] = globSync(
		join(place.cacheFolder, "replays/*/history.calls.jsonl"),
	);
	expect(readFileSync(log ?? "", "utf8")).toContain("adds the times");
}, 60_000);

it("lists the steps when it is not told which one to replay", async () => {
	const { place } = await running(121);
	expect(await replay("accounts", "", place, () => {})).toEqual({
		exitCode: 2,
		text: "Say which step to replay: ratchet replay accounts <step>\n  1 history",
	});
}, 60_000);

const tracesIn = ({ cacheFolder }: { readonly cacheFolder: string }) =>
	globSync(join(cacheFolder, "runs/*/*.jsonl")).map((path) => basename(path));

it("clears the trace of a slice that passes", async () => {
	const { place } = await running(120);
	expect(tracesIn(place)).toEqual([]);
}, 60_000);

it("keeps the trace of a slice whose look back found no cause", async () => {
	const { place, said } = await running(121);
	expect(tracesIn(place)).toEqual(["history.calls.jsonl"]);
	expect(said.at(-1)).toContain("Its trace is kept for the next look back");
}, 60_000);

it("replays a slice from how it was when it went wrong", async () => {
	const left = "export const total = (_: readonly number[]): number => 0;";
	const wrong = "export const total = (_: readonly number[]): number => 1;\n";
	const { place, builder } = await running(
		120,
		null,
		{ "src/history.ts": `${left}\n` },
		wrong,
	);
	putFile(place.repoRoot, "src/history.ts", CODE);
	const before = builder.asked.length;
	await replay("accounts", "history", place, () => {});
	expect(JSON.stringify(builder.asked[before])).toContain(left);
}, 60_000);
