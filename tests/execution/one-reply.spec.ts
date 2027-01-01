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

it("writes nothing when any of the files is refused", async () => {
	const sandbox = aSandbox();
	expect(await handIn(files("src/login.ts", "src/x.ts"), sandbox)).toEqual({
		ok: false,
		problem: expect.stringContaining("src/x.ts"),
	});
	expect(sandbox.changes()).toEqual([]);
});

it.each([
	["is not JSON", "Here is the code", /JSON/],
	["is empty", "", /JSON/],
	[
		"is half an object",
		'{"files":[{"path":"src/login.ts","content":"ab',
		/JSON/,
	],
	["holds no files", '{"files":[]}', /files/],
	[
		"lacks a file's text",
		'{"files":[{"path":"src/login.ts"}]}',
		/content or edits/,
	],
	[
		"gives both a file and changes to it",
		'{"files":[{"path":"a","content":"b","edits":[{"find":"c","replace":"d"}]}]}',
		/content or edits/,
	],
])("says what is wrong when the reply %s", async (_, reply, problem) => {
	expect(await handIn(reply)).toEqual({
		ok: false,
		problem: expect.stringMatching(problem),
	});
});

const edits = (...changes: readonly (readonly [string, string])[]) =>
	JSON.stringify({
		files: [
			{
				path: "src/login.ts",
				edits: changes.map(([find, replace]) => ({ find, replace })),
			},
		],
	});
const aFile = (text: string) => aSandbox({ files: { "src/login.ts": text } });

it("changes part of a file, and leaves the rest as it was", async () => {
	const sandbox = aFile("one\ntwo\nthree\n");
	const handIn2 = await handIn(edits(["two", "2"], ["three", "$&"]), sandbox);
	expect([handIn2, sandbox.changes()[0]?.after]).toEqual([
		{ ok: true },
		"one\n2\n$&\n",
	]);
});

it.each([
	["is not there", "four", 0],
	["is there twice", "one", 2],
	["is empty", "", 0],
])("changes nothing when what to find %s", async (_, find, times) => {
	const sandbox = aFile("one\none\ntwo\n");
	const result = await handIn(edits(["two", "2"], [find, "x"]), sandbox);
	expect(result).toEqual({
		ok: false,
		problem: expect.stringContaining(`is there ${times} times`),
	});
	expect(sandbox.changes()).toEqual([]);
});

it("makes two changes to one file, though they come apart", async () => {
	const sandbox = aFile("one\ntwo\n");
	const change = (find: string, replace: string) => ({
		path: "src/login.ts",
		edits: [{ find, replace }],
	});
	await handIn(
		JSON.stringify({ files: [change("one", "1"), change("two", "2")] }),
		sandbox,
	);
	expect(sandbox.changes()[0]?.after).toBe("1\n2\n");
});
