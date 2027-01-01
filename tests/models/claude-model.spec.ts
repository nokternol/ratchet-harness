import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { claudeModel } from "../../src/models/claude-model.ts";
import { aTool } from "../support/a-tool.ts";

const GOOD = JSON.stringify({
	is_error: false,
	result: "Hi there",
	session_id: "1",
});
const ARGS = [
	"--print",
	"--output-format",
	"json",
	"--no-session-persistence",
	"--setting-sources",
	"",
	"--strict-mcp-config",
	"--disable-slash-commands",
	"--tools",
	"",
	"--system-prompt",
	"Be brief",
];
const entry = { name: "mine", starts: "T3_ARCHITECTURAL" } as const;
const message = { system: "Be brief", user: "Hello" };
const start = async (listed: Parameters<typeof claudeModel>[0] = entry) => {
	const { runTool, started } = aTool(GOOD);
	await claudeModel(listed, runTool).complete(message);
	return started[0];
};

it("gives the text of the answer", async () => {
	const { runTool } = aTool(GOOD);
	expect(await claudeModel(entry, runTool).complete(message)).toEqual({
		text: "Hi there",
	});
});

it("starts with its own tools off", async () => {
	expect(await start()).toMatchObject({ tool: "claude", args: ARGS });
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

it("reads the message from its input", async () => {
	expect((await start())?.input).toBe("Hello");
});

it("says why it failed when it knows", async () => {
	const { runTool } = aTool(
		JSON.stringify({ is_error: true, result: "Usage limit reached" }),
		1,
	);
	const asking = claudeModel(entry, runTool).complete(message);
	await expect(asking).rejects.toThrow("Usage limit reached");
});

it.each([
	["ends badly", GOOD, 1],
	["says it failed", GOOD.replace("false", "true"), 0],
	["gives an empty answer", GOOD.replace("Hi there", ""), 0],
	["gives something else", "Not signed in", 0],
])("fails by the model's name when it %s", async (_, stdout, exitCode) => {
	const { runTool } = aTool(stdout, exitCode);
	await expect(claudeModel(entry, runTool).complete(message)).rejects.toThrow(
		"mine",
	);
});

it("repeats what it said when that was no answer", async () => {
	const { runTool } = aTool("Not signed in");
	const asking = claudeModel(entry, runTool).complete(message);
	await expect(asking).rejects.toThrow("Not signed in");
});
