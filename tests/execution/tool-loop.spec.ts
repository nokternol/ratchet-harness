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
		maxTurns: 10,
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

it("stops a model that never finishes", async () => {
	const { handIn } = await run([list, list, list], { maxTurns: 3 });
	expect(handIn).toEqual({
		ok: false,
		problem: expect.stringMatching(/finish/),
	});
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
