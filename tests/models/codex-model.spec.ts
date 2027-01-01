import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { codexModel } from "../../src/models/codex-model.ts";
import { aTool } from "../support/a-tool.ts";

const said = (text: string) => ({
	type: "item.completed",
	item: { id: "item_1", type: "agent_message", text },
});
const lines = (...events: readonly unknown[]) =>
	events.map((event) => JSON.stringify(event)).join("\n");
const started = { type: "thread.started", thread_id: "1" };
const ended = {
	type: "turn.completed",
	usage: { input_tokens: 1, output_tokens: 1 },
};
const GOOD = lines(
	started,
	{ type: "turn.started" },
	said("Let me think"),
	said("Hi there"),
	ended,
);
const ARGS = [
	"exec",
	"--json",
	"--ephemeral",
	"--ignore-user-config",
	"--ignore-rules",
	"--skip-git-repo-check",
	"--sandbox",
	"read-only",
	"--config",
	'approval_policy="never"',
	"--config",
	'web_search="disabled"',
	...[
		"shell_tool",
		"unified_exec",
		"view_image",
		"apps",
		"plugins",
		"browser_use",
		"computer_use",
		"image_generation",
		"multi_agent",
	].flatMap((feature) => ["--disable", feature]),
	"-",
];
const entry = { name: "mine", starts: "T3_ARCHITECTURAL" } as const;
const message = { system: "Be brief", user: "Hello" };
const start = async (listed: Parameters<typeof codexModel>[0] = entry) => {
	const { runTool, started } = aTool(GOOD);
	await codexModel(listed, runTool).complete(message);
	return started[0];
};

it("gives the text of the answer", async () => {
	const { runTool } = aTool(GOOD);
	expect(await codexModel(entry, runTool).complete(message)).toEqual({
		text: "Hi there",
	});
});

it("starts with its own tools off", async () => {
	expect(await start()).toMatchObject({ tool: "codex", args: ARGS });
});

it("uses the model with the effort the list names", async () => {
	const command = await start({ ...entry, model: "big", effort: "low" });
	expect(command?.args).toEqual(
		expect.arrayContaining(["--model", "big", "--effort", "low"]),
	);
});

it("starts in a folder that is gone afterwards", async () => {
	const command = await start();
	expect(existsSync(command?.cwd ?? ".")).toBe(false);
});

it("reads what it is told, then the message, from its input", async () => {
	expect((await start())?.input).toBe("Be brief\n\nHello");
});

it.each([
	["ends badly", GOOD, 1],
	["never finishes", lines(started, said("Hi th")), 0],
	["says nothing", lines(started, ended), 0],
	["gives something else", "Not signed in", 0],
])("fails by the model's name when it %s", async (_, stdout, exitCode) => {
	const { runTool } = aTool(stdout, exitCode);
	await expect(codexModel(entry, runTool).complete(message)).rejects.toThrow(
		"mine",
	);
});

it("repeats what it said when that was no answer", async () => {
	const { runTool } = aTool("Not signed in");
	const asking = codexModel(entry, runTool).complete(message);
	await expect(asking).rejects.toThrow("Not signed in");
});

it("answers with the last thing it said, whatever else it did", async () => {
	const tool = {
		type: "item.completed",
		item: { type: "tool_call", text: "exec" },
	};
	const { runTool } = aTool(
		lines(said("One"), said("Two"), said("Three"), tool, ended),
	);
	expect(await codexModel(entry, runTool).complete(message)).toEqual({
		text: "Three",
	});
});
