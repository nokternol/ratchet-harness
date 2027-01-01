import { z } from "zod";
import type { LlmClient } from "../core/index.ts";
import type { RunTool, ToolRun } from "../gates/index.ts";
import { failedModel } from "./failed-model.ts";
import { inEmptyFolder } from "./in-empty-folder.ts";
import { jsonLines } from "./json-lines.ts";
import type { CommandEntry } from "./model-types.ts";

const answer = z.object({
	is_error: z.boolean(),
	result: z.string(),
});

const readAnswer = ({ stdout, exitCode }: ToolRun): string => {
	const [reading] = jsonLines(stdout).map((line) => answer.safeParse(line));
	if (!reading?.success) throw new Error(`it said: ${stdout.trim()}`);
	const { is_error, result } = reading.data;
	if (is_error) throw new Error(result);
	if (exitCode !== 0) throw new Error(`it ended with ${exitCode}`);
	if (!result.trim()) throw new Error("it gave an empty answer");
	return result;
};

export const claudeModel = (
	entry: Omit<CommandEntry, "via">,
	runTool: RunTool,
): LlmClient => ({
	async complete({ system, user }) {
		const args = [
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
			system,
		];
		if (entry.model) args.push("--model", entry.model);
		if (entry.effort) args.push("--effort", entry.effort);

		try {
			const run = await inEmptyFolder((cwd) =>
				runTool({ tool: "claude", args, cwd, input: user }),
			);
			return { text: readAnswer(run) };
		} catch (cause) {
			throw failedModel(entry.name, cause);
		}
	},
});
