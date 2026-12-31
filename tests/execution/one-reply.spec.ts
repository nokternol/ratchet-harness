import { expect, it } from "vitest";
import { ONE_REPLY_PROMPT } from "../../src/execution/executor-prompts.ts";
import { oneReply } from "../../src/execution/one-reply.ts";
import { aModel } from "../support/a-model.ts";
import { aSandbox } from "../support/a-sandbox.ts";

const files = (...paths: string[]) =>
	JSON.stringify({
		files: paths.map((path) => ({ path, content: `text of ${path}` })),
	});
const handIn = (reply: string, sandbox = aSandbox()) =>
	oneReply({ model: aModel(reply), work: "Log in", sandbox });

it("writes each file it is given", async () => {
	const sandbox = aSandbox({ writable: ["src/a.ts", "src/b.ts"] });
	await handIn(files("src/a.ts", "src/b.ts"), sandbox);
	expect(sandbox.changes().map(({ after }) => after)).toEqual([
		"text of src/a.ts",
		"text of src/b.ts",
	]);
});

it("hands in once every file is written", async () => {
	expect(await handIn(files("src/login.ts"))).toEqual({ ok: true });
});

it("takes work that came with a few words", async () => {
	const reply = `I took a guess.\n${files("src/login.ts")}\nNot run.`;
	expect(await handIn(reply)).toEqual({ ok: true });
});

it("asks once, for JSON, with the work", async () => {
	const model = aModel(files("src/login.ts"));
	await oneReply({ model, work: "Log in", sandbox: aSandbox() });
	expect(model.asked).toEqual([
		{ system: ONE_REPLY_PROMPT, user: "Log in", jsonMode: true },
	]);
});

it("says which files were refused", async () => {
	expect(await handIn(files("src/x.ts", "src/y.ts"))).toEqual({
		ok: false,
		problem: expect.stringMatching(/src\/x\.ts[\s\S]*src\/y\.ts/),
	});
});

it("hands in the files it may write, though others were refused", async () => {
	expect(await handIn(files("src/x.ts", "src/login.ts"))).toEqual({
		ok: true,
		refused: expect.stringContaining("src/x.ts"),
	});
});

it.each([
	["is not JSON", "Here is the code", /JSON/],
	["is empty", "", /JSON/],
	["was cut short", '{"files":[{"path":"src/login.ts","content":"ab', /JSON/],
	["holds no files", '{"files":[]}', /files/],
	["lacks a file's text", '{"files":[{"path":"src/login.ts"}]}', /content/],
])("says what is wrong when the reply %s", async (_, reply, problem) => {
	expect(await handIn(reply)).toEqual({
		ok: false,
		problem: expect.stringMatching(problem),
	});
});
