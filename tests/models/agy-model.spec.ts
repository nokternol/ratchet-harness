import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { agyModel } from "../../src/models/agy-model.ts";
import { aTool } from "../support/a-tool.ts";

const step = (step_type: string) => ({
	event: "step_update",
	step_update: { step_type, state: "DONE" },
});
const result = (status: string, response: string) => ({
	event: "result",
	result: { status, response },
});
const lines = (...events: readonly unknown[]) =>
	events.map((event) => JSON.stringify(event)).join("\n");
const GOOD = `warning: something small\n${lines(
	{ event: "init", init: { tools: ["read_file"] } },
	step("user_input"),
	step("agent_response"),
	result("SUCCESS", "Hi there"),
)}`;
const DENIED = [
	"read_file(*)",
	"write_file(*)",
	"command(*)",
	"read_url(*)",
	"mcp(*)",
	"execute_url(*)",
];
const ARGS = [
	"--sandbox",
	"--disable-slash-commands",
	"--input-format",
	"stream-json",
	"--output-format",
	"stream-json",
	"--settings",
	JSON.stringify({ permissions: { deny: DENIED } }),
];
const entry = { name: "mine", starts: "T3_ARCHITECTURAL" } as const;
const message = { system: "Be brief", user: "Hello" };
const start = async (listed: Parameters<typeof agyModel>[0] = entry) => {
	const { runTool, started } = aTool(GOOD);
	await agyModel(listed, runTool).complete(message);
	return started[0];
};

it("gives the text of the answer", async () => {
	const { runTool } = aTool(GOOD);
	expect(await agyModel(entry, runTool).complete(message)).toEqual({
		text: "Hi there",
	});
});

it("starts with its own tools off", async () => {
	expect(await start()).toMatchObject({ tool: "agy", args: ARGS });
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

it("is told that it has no tools, then what it is told, then the message", async () => {
	expect(JSON.parse((await start())?.input ?? "")).toEqual({
		event: "user",
		message: {
			role: "user",
			content: expect.stringMatching(
				/^You have no tools\.[\s\S]*\n\nBe brief\n\nHello$/,
			),
		},
	});
});

it.each([
	["ends badly", GOOD, 1],
	["used a tool", lines(step("tool"), result("SUCCESS", "Hi there")), 0],
	["says it failed", lines(result("ERROR", "Hi there")), 0],
	["gives an empty answer", lines(result("SUCCESS", "")), 0],
	["never finishes", lines(step("agent_response")), 0],
	["gives something else", "Not signed in", 0],
])("fails by the model's name when it %s", async (_, stdout, exitCode) => {
	const { runTool } = aTool(stdout, exitCode);
	await expect(agyModel(entry, runTool).complete(message)).rejects.toThrow(
		"mine",
	);
});

it("says so when its answer is refused for using a tool", async () => {
	const { runTool } = aTool(lines(step("tool"), result("SUCCESS", "Hi there")));
	const asking = agyModel(entry, runTool).complete(message);
	await expect(asking).rejects.toThrow("used a tool");
});

it("repeats what it said when that was no answer", async () => {
	const { runTool } = aTool("Not signed in");
	const asking = agyModel(entry, runTool).complete(message);
	await expect(asking).rejects.toThrow("Not signed in");
});

it.each([
	["letters", "a".repeat(190_000)],
	["letters that take more room", "é".repeat(95_000)],
])("sends no message that its command would cut: %s", async (_, user) => {
	const { runTool, started } = aTool(GOOD);
	const asking = agyModel(entry, runTool).complete({ system: "", user });
	await expect(asking).rejects.toThrow(/mine: .*too long/);
	expect(started).toEqual([]);
});
