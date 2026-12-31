import { expect, it } from "vitest";
import {
	LISTED_FILES_PROMPT,
	WHOLE_REPO_PROMPT,
} from "../../src/execution/executor-prompts.ts";
import { toolLoop } from "../../src/execution/tool-loop.ts";
import { aModel } from "../support/a-model.ts";
import { aSandbox } from "../support/a-sandbox.ts";

const read = (path: string) => JSON.stringify({ tool: "read", path });
const write = (path: string, content: string) =>
	JSON.stringify({ tool: "write", path, content });
const list = JSON.stringify({ tool: "list" });
const finish = JSON.stringify({ tool: "finish" });

const run = async (
	replies: readonly string[],
	tools: Partial<Parameters<typeof toolLoop>[0]> = {},
) => {
	const model = aModel(...replies);
	const sandbox = aSandbox({
		files: { "src/user.ts": "type User", "secret.txt": "hunter2" },
	});
	const handIn = await toolLoop({
		mayRead: (path) => path === "src/user.ts",
		idleTurns: 3,
		mostMs: 10_000,
		...tools,
	})({ model, work: "Log in", sandbox });
	return {
		handIn,
		sandbox,
		asked: model.asked,
		last: model.asked.at(-1)?.user,
	};
};

it("hands in when it finishes", async () => {
	const { handIn } = await run([finish]);
	expect(handIn).toEqual({ ok: true });
});

it("writes a file", async () => {
	const { sandbox } = await run([write("src/login.ts", "new"), finish]);
	expect(sandbox.changes()).toMatchObject([
		{ path: "src/login.ts", after: "new" },
	]);
});

it("starts from the work alone, and asks for JSON", async () => {
	const { asked } = await run([finish]);
	expect(asked).toEqual([
		{ system: LISTED_FILES_PROMPT, user: "Log in", jsonMode: true },
	]);
});

it("shows a file it may read", async () => {
	const { last } = await run([read("src/user.ts"), finish]);
	expect(last).toContain("type User");
});

it("keeps the work and every earlier step in view", async () => {
	const { last } = await run([
		read("src/user.ts"),
		write("src/login.ts", "new"),
		finish,
	]);
	expect(last).toMatch(/^Log in[\s\S]*type User[\s\S]*src\/login\.ts/);
});

it("does not show a file it may not read", async () => {
	const { last } = await run([read("secret.txt"), finish]);
	expect(last).not.toContain("hunter2");
});

it("says that a file may not be read", async () => {
	const { last } = await run([read("secret.txt"), finish]);
	expect(last).toMatch(/may not read secret\.txt/);
});

it("lets it read back what it wrote", async () => {
	const { last } = await run([
		write("src/login.ts", "mine"),
		read("src/login.ts"),
		finish,
	]);
	expect(last?.match(/mine/g)).toHaveLength(2);
});

it("says why a write was refused", async () => {
	const { last } = await run([write("src/x.ts", "new"), finish]);
	expect(last).toContain("You may not write src/x.ts");
});

it("lists the files when it may look round the repo", async () => {
	const { last } = await run([list, finish], {
		listFiles: async () => ["src/user.ts", "README.md"],
	});
	expect(last).toContain("README.md");
});

it("is told that it may look round the repo", async () => {
	const { asked } = await run([finish], { listFiles: async () => [] });
	expect(asked[0]?.system).toBe(WHOLE_REPO_PROMPT);
});

it("cannot list the files otherwise", async () => {
	const { last } = await run([list, finish]);
	expect(last).toMatch(/tool/);
});

it("says what was wrong with a reply it cannot read", async () => {
	const { last } = await run(["I will start now", finish]);
	expect(last).toContain("JSON");
});

const mine = write("src/login.ts", "mine");
const look = read("src/user.ts");
const back = read("src/login.ts");

it.each([
	["reads the same file over and over", [mine, look, look, look, look]],
	["writes the same again and again", [mine, mine, mine, mine]],
	["asks for what it may not have", [mine, ...Array(4).fill(read("no"))]],
	["never sends a step", [mine, "Done!", "Done!", "I have finished"]],
	["goes to and fro between two steps", [mine, look, back, look, back, look]],
])("takes the work of a model that %s", async (_, replies) => {
	const { handIn, asked } = await run(replies);
	expect({ handIn, asked: asked.length }).toEqual({
		handIn: { ok: true, ended: "loop" },
		asked: replies.length,
	});
});

it("fails a model that goes in circles and has written nothing", async () => {
	const { handIn } = await run([list, list, list, list]);
	expect(handIn).toEqual({
		ok: false,
		problem: "It went in circles and wrote nothing",
		ended: "loop",
	});
});

it("lets a model go on for as long as each step brings something new", async () => {
	const drafts = Array.from({ length: 60 }, (_, n) =>
		write("src/login.ts", `draft ${n}`),
	);
	const { handIn } = await run([...drafts, finish]);
	expect(handIn).toEqual({ ok: true });
});

it("lets a model repeat a step or two and then go on", async () => {
	const { handIn } = await run([look, look, look, mine, mine, finish]);
	expect(handIn).toEqual({ ok: true });
});

it("lets a model read a file again once it has changed", async () => {
	const steps = [1, 2, 3, 4].flatMap((n) => [
		write("src/login.ts", `draft ${n}`),
		back,
	]);
	expect((await run([...steps, finish])).handIn).toEqual({ ok: true });
});

it("takes the work of a model that is out of time", async () => {
	const { handIn } = await run([mine], { mostMs: 0 });
	expect(handIn).toEqual({ ok: true, ended: "time" });
});

it("shows the model its own steps", async () => {
	const step = write("src/login.ts", "mine");
	const { last } = await run([step, finish]);
	expect(last).toContain(step);
});

it("shows a file it reads once", async () => {
	const { last } = await run([
		write("src/login.ts", "mine"),
		read("src/login.ts"),
		finish,
	]);
	expect(last?.split("\nmine")).toHaveLength(2);
});

it("may not read other files once it has written one", async () => {
	const { last } = await run([
		write("src/login.ts", "mine"),
		read("secret.txt"),
		finish,
	]);
	expect(last).not.toContain("hunter2");
});

const change = (path: string, find: string, replace: string) =>
	JSON.stringify({ tool: "edit", path, find, replace });

it("changes part of a file", async () => {
	const { sandbox } = await run([
		write("src/login.ts", "one two"),
		change("src/login.ts", "two", "2"),
		finish,
	]);
	expect(sandbox.changes()[0]?.after).toBe("one 2");
});

it("tells the model when a change could not be made", async () => {
	const { last } = await run([
		write("src/login.ts", "one one"),
		change("src/login.ts", "one", "1"),
		finish,
	]);
	expect(last).toContain("is there 2 times");
});

it("does not say what is in a file that it may not read", async () => {
	const { last } = await run([change("secret.txt", "hunter", "x"), finish]);
	expect(last).toContain("You may not read secret.txt");
});
