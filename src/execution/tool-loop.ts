import { z } from "zod";
import { objectIn, readReply } from "../core/index.ts";
import type { Executor, Sandbox } from "./execution-types.ts";
import { LISTED_FILES_PROMPT, WHOLE_REPO_PROMPT } from "./executor-prompts.ts";

const StepSchema = z.discriminatedUnion("tool", [
	z.object({ tool: z.literal("read"), path: z.string() }),
	z.object({ tool: z.literal("write"), path: z.string(), content: z.string() }),
	z.object({ tool: z.literal("list") }),
	z.object({ tool: z.literal("finish") }),
]);
type Step = Exclude<z.infer<typeof StepSchema>, { tool: "finish" }>;

interface Tools {
	readonly mayRead: (path: string) => boolean;
	readonly listFiles?: () => Promise<readonly string[]>;
	readonly maxTurns: number;
}

const read = (path: string, tools: Tools, sandbox: Sandbox): string => {
	const isItsOwn = sandbox.changes().some((change) => change.path === path);
	if (!isItsOwn && !tools.mayRead(path)) return `You may not read ${path}`;
	const result = sandbox.read(path);
	return result.ok ? `${path}\n${result.text}` : result.reason;
};

const write = (path: string, content: string, sandbox: Sandbox): string => {
	const result = sandbox.write(path, content);
	return result.ok ? `Wrote ${path}` : result.reason;
};

/** Does one step, and gives what to tell the model of it. */
const take = async (
	step: Step,
	tools: Tools,
	sandbox: Sandbox,
): Promise<string> => {
	switch (step.tool) {
		case "read":
			return read(step.path, tools, sandbox);
		case "write":
			return write(step.path, step.content, sandbox);
		case "list":
			return tools.listFiles
				? (await tools.listFiles()).join("\n")
				: "The list tool is not available";
	}
};

export const toolLoop =
	(tools: Tools): Executor =>
	async ({ model, work, sandbox }) => {
		const system = tools.listFiles ? WHOLE_REPO_PROMPT : LISTED_FILES_PROMPT;
		const said = [work];
		for (let turn = 0; turn < tools.maxTurns; turn += 1) {
			const reply = await model.complete({
				system,
				user: said.join("\n"),
				jsonMode: true,
			});
			const reading = readReply(objectIn(reply), StepSchema);
			if (!reading.ok) {
				said.push(
					`You: ${reply}`,
					`The reply could not be read: ${reading.problem}`,
				);
				continue;
			}
			const step = reading.value;
			if (step.tool === "finish") return { ok: true };
			said.push(`You: ${reply}`, await take(step, tools, sandbox));
		}
		return { ok: false, problem: "The model did not finish" };
	};
