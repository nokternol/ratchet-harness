import { z } from "zod";
import { objectIn, readReply } from "../core/index.ts";
import { applyEdits, type Edit } from "./apply-edits.ts";
import type { CutShort, Executor, Sandbox } from "./execution-types.ts";
import { LISTED_FILES_PROMPT, WHOLE_REPO_PROMPT } from "./executor-prompts.ts";

const StepSchema = z.discriminatedUnion("tool", [
	z.object({ tool: z.literal("read"), path: z.string() }),
	z.object({ tool: z.literal("write"), path: z.string(), content: z.string() }),
	z.object({
		tool: z.literal("edit"),
		path: z.string(),
		find: z.string(),
		replace: z.string(),
	}),
	z.object({ tool: z.literal("list") }),
	z.object({ tool: z.literal("finish") }),
]);
type Step = Exclude<z.infer<typeof StepSchema>, { tool: "finish" }>;

interface Tools {
	readonly mayRead: (path: string) => boolean;
	readonly listFiles?: () => Promise<readonly string[]>;
	/** Turns in a row that bring nothing new before its work is taken as it is. */
	readonly idleTurns: number;
	/** How long it may go on asking for turns. */
	readonly mostMs: number;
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

const edit = (path: string, change: Edit, tools: Tools, sandbox: Sandbox) => {
	const isItsOwn = sandbox.changes().some((one) => one.path === path);
	if (!isItsOwn && !tools.mayRead(path)) return `You may not read ${path}`;
	const now = sandbox.read(path);
	if (!now.ok) return now.reason;
	const edited = applyEdits(now.text, [change]);
	return edited.ok ? write(path, edited.text, sandbox) : edited.reason;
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
		case "edit":
			return edit(step.path, step, tools, sandbox);
		case "list":
			return tools.listFiles
				? (await tools.listFiles()).join("\n")
				: "The list tool is not available";
	}
};

/** Counts the turns in a row that brought a model nothing new. The same step with the same answer is nothing new. */
const idleCount = () => {
	const answers = new Map<string, string>();
	let idle = 0;
	return {
		get: () => idle,
		unreadable: () => {
			idle += 1;
		},
		took: (step: Step, answer: string) => {
			const key = JSON.stringify(step);
			idle = answers.get(key) === answer ? idle + 1 : 0;
			answers.set(key, answer);
		},
	};
};

const ENDINGS = {
	loop: "It went in circles",
	time: "It ran out of time",
} as const satisfies Record<CutShort, string>;

/** Lets a model work a turn at a time. One that goes in circles is stopped, and what it has written is checked like any other work: it may be done, and not have said so. */
export const toolLoop =
	(tools: Tools): Executor =>
	async ({ model, work, sandbox }) => {
		const system = tools.listFiles ? WHOLE_REPO_PROMPT : LISTED_FILES_PROMPT;
		const said = [work];
		const startedAt = performance.now();
		const idle = idleCount();
		const isGoingOn = () =>
			idle.get() < tools.idleTurns &&
			performance.now() - startedAt < tools.mostMs;
		do {
			const reply = await model.complete({
				system,
				user: said.join("\n"),
				jsonMode: true,
			});
			const reading = readReply(objectIn(reply), StepSchema);
			if (!reading.ok) {
				idle.unreadable();
				said.push(
					`You: ${reply}`,
					`The reply could not be read: ${reading.problem}`,
				);
				continue;
			}
			const step = reading.value;
			if (step.tool === "finish") return { ok: true };
			const answer = await take(step, tools, sandbox);
			idle.took(step, answer);
			said.push(`You: ${reply}`, answer);
		} while (isGoingOn());
		const ended = idle.get() < tools.idleTurns ? "time" : "loop";
		return sandbox.changes().length > 0
			? { ok: true, ended }
			: {
					ok: false,
					problem: `${ENDINGS[ended]} and wrote nothing`,
					ended,
				};
	};
