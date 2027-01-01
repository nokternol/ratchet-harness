import { z } from "zod";
import type { LlmClient } from "../core/index.ts";
import type { RunTool, ToolRun } from "../gates/index.ts";
import { failedModel } from "./failed-model.ts";
import { inEmptyFolder } from "./in-empty-folder.ts";
import { jsonLines } from "./json-lines.ts";
import type { CommandEntry } from "./model-types.ts";

const deny = [
	"read_file(*)",
	"write_file(*)",
	"command(*)",
	"read_url(*)",
	"mcp(*)",
	"execute_url(*)",
];

/** Its tools are named to it even though they are denied. Unless told, it tries one, and the answer is lost. */
const NO_TOOLS =
	"You have no tools. Everything you need is in this message. Answer at once, in text.";

/** The command cuts the end off a longer message, and does not say so. It was seen to at 192,000. */
const MOST_BYTES = 190_000;

/** The steps of a turn that used no tool. */
const HARMLESS = ["user_input", "agent_response"];

const event = z.discriminatedUnion("event", [
	z.object({
		event: z.literal("step_update"),
		step_update: z.object({ step_type: z.string() }),
	}),
	z.object({
		event: z.literal("result"),
		result: z.object({
			status: z.string(),
			response: z.string(),
			error: z.string().optional(),
		}),
	}),
]);

const readAnswer = ({ stdout, exitCode }: ToolRun): string => {
	const events = jsonLines(stdout).flatMap((line) => {
		const reading = event.safeParse(line);
		return reading.success ? [reading.data] : [];
	});
	const usedATool = events.some(
		(each) =>
			each.event === "step_update" &&
			!HARMLESS.includes(each.step_update.step_type),
	);
	if (usedATool) throw new Error("it used a tool, so its answer is refused");
	const end = events.find((each) => each.event === "result")?.result;
	if (!end) throw new Error(`it did not finish: ${stdout.trim()}`);
	if (exitCode !== 0 || end.status !== "SUCCESS")
		throw new Error(end.error ?? `it ended with ${end.status} ${exitCode}`);
	if (!end.response.trim()) throw new Error("it gave an empty answer");
	return end.response;
};

export const agyModel = (
	entry: Omit<CommandEntry, "via">,
	runTool: RunTool,
): LlmClient => ({
	async complete({ system, user }) {
		const args = [
			"--sandbox",
			"--disable-slash-commands",
			"--input-format",
			"stream-json",
			"--output-format",
			"stream-json",
			"--settings",
			JSON.stringify({ permissions: { deny } }),
		];
		if (entry.model) args.push("--model", entry.model);
		if (entry.effort) args.push("--effort", entry.effort);

		const content = `${NO_TOOLS}\n\n${system}\n\n${user}`;
		const input = JSON.stringify({
			event: "user",
			message: { role: "user", content },
		});
		try {
			if (Buffer.byteLength(content) > MOST_BYTES)
				throw new Error("the message is too long for its command");
			const run = await inEmptyFolder((cwd) =>
				runTool({ tool: "agy", args, cwd, input }),
			);
			return { text: readAnswer(run) };
		} catch (cause) {
			throw failedModel(entry.name, cause);
		}
	},
});
