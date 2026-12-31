import { join } from "node:path";
import { expect, it } from "vitest";
import { ratchet } from "../../src/cli/ratchet.ts";
import { aFailedResult } from "../support/a-gate.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { aLockName } from "../support/a-lock.ts";
import { aModelServer } from "../support/a-model-server.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

/** A place that holds these files, whose one gate runs this code. */
const placeWhere = (
	code: string,
	files: Readonly<Record<string, string>> = {},
) => ({
	repoRoot: aGitRepo({
		...files,
		"ratchet.config.ts": `
let runs = 0;
const run = async () => { ${code} };
export default () => ({ gates: { test: { stage: "test", run } } });
`,
	}),
	cacheFolder: aRepo(),
	lockName: aLockName(),
	timeoutMs: 10_000,
	modelList: join(aRepo(), "models.json"),
	env: {},
});
const passing = "return { passed: true };";
const failing = `return ${JSON.stringify(aFailedResult())};`;

it("ends with 0 when the code passes", async () => {
	expect(await ratchet(["check"], placeWhere(passing))).toEqual({
		exitCode: 0,
		text: "passed",
	});
});

it("ends with 1 when the code fails", async () => {
	const { exitCode } = await ratchet(["check"], placeWhere(failing));
	expect(exitCode).toBe(1);
});

it("names each failure", async () => {
	const { text } = await ratchet(["check"], placeWhere(failing));
	expect(text).toContain("src/a.ts");
});

it("shows the line at fault", async () => {
	const place = placeWhere(failing, { "src/a.ts": "first\nsecond\nthird\n" });
	expect((await ratchet(["check"], place)).text).toContain("> second");
});

it("ends with 2 and the reason when a tool is broken", async () => {
	const place = placeWhere('throw new Error("vitest: it gave no report");');
	expect(await ratchet(["check"], place)).toEqual({
		exitCode: 2,
		text: "vitest: it gave no report",
	});
});

it("runs the gates again for --fresh", async () => {
	const place = placeWhere(
		'if (++runs > 1) throw new Error("it ran again"); return { passed: true };',
	);
	await ratchet(["check"], place);
	expect((await ratchet(["check", "--fresh"], place)).text).toBe(
		"it ran again",
	);
});

it.each([
	{ args: ["chekc"] },
	{ args: ["check", "--frehs"] },
	{ args: ["run"] },
	{ args: ["run", "a", "b"] },
	{ args: ["approve"] },
	{ args: ["start", "a"] },
])("shows how to use it for: $args", async ({ args }) => {
	expect(await ratchet(args, placeWhere(passing))).toEqual({
		exitCode: 2,
		text: expect.stringContaining("Carry on:   ratchet next <short-name>"),
	});
});

it("says what to do first to an agent that names no command", async () => {
	const { exitCode, text } = await ratchet([], placeWhere(passing));
	expect([exitCode, text.includes("ratchet start")]).toEqual([0, true]);
});

const listing = (url: string) => {
	const folder = aRepo();
	const home = { name: "home", via: "openai", model: "small", starts: "T1" };
	putFile(folder, "models.json", JSON.stringify([{ ...home, url }]));
	return {
		...placeWhere(passing),
		modelList: join(folder, "models.json"),
	};
};

it("ends with 0 when every listed model answers", async () => {
	const { url } = await aModelServer({
		body: JSON.stringify({
			choices: [{ message: { content: "yes" }, finish_reason: "stop" }],
		}),
	});
	expect(await ratchet(["models"], listing(url))).toEqual({
		exitCode: 0,
		text: expect.stringContaining("home"),
	});
});

it("ends with 1 when a listed model does not answer", async () => {
	const { url } = await aModelServer({ status: 500, body: "out of memory" });
	expect(await ratchet(["models"], listing(url))).toEqual({
		exitCode: 1,
		text: expect.stringContaining("out of memory"),
	});
});

it("says where to list models when there are none", async () => {
	const place = placeWhere(passing);
	expect(await ratchet(["models"], place)).toEqual({
		exitCode: 2,
		text: expect.stringContaining(place.modelList),
	});
});

it("uses the saved result when the code has not changed", async () => {
	const place = placeWhere(
		'if (++runs > 1) throw new Error("it ran again"); return { passed: true };',
	);
	await ratchet(["check"], place);
	expect((await ratchet(["check"], place)).text).toBe("passed");
});

it("ends with 2 when it is asked to run a plan that is not there", async () => {
	expect(await ratchet(["run", "accounts"], placeWhere(passing))).toEqual({
		exitCode: 2,
		text: expect.stringContaining("could not be read"),
	});
});
