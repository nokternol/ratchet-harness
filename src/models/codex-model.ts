import { z } from "zod";
import type { LlmClient } from "../core/index.ts";
import type { RunTool, ToolRun } from "../gates/index.ts";
import { failedModel } from "./failed-model.ts";
import { inEmptyFolder } from "./in-empty-folder.ts";
import { jsonLines } from "./json-lines.ts";
import type { CommandEntry } from "./model-types.ts";

const disabled = [
	"shell_tool",
	"unified_exec",
	"view_image",
	"apps",
	"plugins",
	"browser_use",
	"computer_use",
	"image_generation",
	"multi_agent",
];

const event = z.discriminatedUnion("type", [
	z.object({ type: z.literal("turn.completed") }),
	z.object({
		type: z.literal("item.completed"),
		item: z.object({ type: z.string(), text: z.string().default("") }),
	}),
]);

const readAnswer = ({ stdout, exitCode }: ToolRun): string => {
	if (exitCode !== 0)
		throw new Error(`it ended with ${exitCode}: ${stdout.trim()}`);
	const events = jsonLines(stdout).flatMap((line) => {
		const reading = event.safeParse(line);
		return reading.success ? [reading.data] : [];
	});
	if (!events.some(({ type }) => type === "turn.completed"))
		throw new Error(`it did not finish: ${stdout.trim()}`);
	const said = events.flatMap((each) =>
		each.type === "item.completed" && each.item.type === "agent_message"
			? [each.item.text]
			: [],
	);
	const answer = said.at(-1)?.trim();
	if (!answer) throw new Error("it gave an empty answer");
	return answer;
};

export const codexModel = (
	entry: Omit<CommandEntry, "via">,
	runTool: RunTool,
): LlmClient => ({
	async complete({ system, user }) {
		const args = [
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
			...disabled.flatMap((feature) => ["--disable", feature]),
		];
		if (entry.model) args.push("--model", entry.model);
		if (entry.effort) args.push("--effort", entry.effort);
		args.push("-");

		try {
			const input = `${system}\n\n${user}`;
			const run = await inEmptyFolder((cwd) =>
				runTool({ tool: "codex", args, cwd, input }),
			);
			return { text: readAnswer(run) };
		} catch (cause) {
			throw failedModel(entry.name, cause);
		}
	},
});
