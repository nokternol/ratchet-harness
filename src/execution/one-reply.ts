import { z } from "zod";
import { ask } from "../core/index.ts";
import { applyEdits } from "./apply-edits.ts";
import type { Executor, Sandbox } from "./execution-types.ts";
import { ONE_REPLY_PROMPT } from "./executor-prompts.ts";

const replySchema = z.object({
	files: z
		.array(
			z
				.object({
					path: z.string(),
					content: z.string().optional(),
					edits: z
						.array(z.object({ find: z.string(), replace: z.string() }))
						.min(1)
						.optional(),
				})
				.refine(
					({ content, edits }) =>
						(content === undefined) !== (edits === undefined),
					{ message: "give either content or edits" },
				),
		)
		.min(1),
});
type FileReply = z.infer<typeof replySchema>["files"][number];

/** Every file as the reply leaves it, or each change in it that does not fit. */
const filesAfter = (
	files: readonly FileReply[],
	sandbox: Sandbox,
): { readonly after: Map<string, string>; readonly problems: string[] } => {
	const after = new Map<string, string>();
	const problems: string[] = [];
	for (const { path, content, edits = [] } of files) {
		if (content !== undefined) {
			after.set(path, content);
			continue;
		}
		const earlier = after.get(path);
		const now =
			earlier === undefined
				? sandbox.read(path)
				: ({ ok: true, text: earlier } as const);
		const edited = now.ok ? applyEdits(now.text, edits) : now;
		if (edited.ok) after.set(path, edited.text);
		else problems.push(`${path}: ${edited.reason}`);
	}
	return { after, problems };
};

export const oneReply: Executor = async ({ model, work, sandbox }) => {
	const reading = await ask(
		model,
		{ system: ONE_REPLY_PROMPT, user: work },
		replySchema,
	);
	if (!reading.ok) return { ok: false, problem: reading.problem };

	const { after, problems } = filesAfter(reading.value.files, sandbox);
	if (problems.length > 0) return { ok: false, problem: problems.join("\n") };
	const written = sandbox.writeAll(after);
	return written.ok
		? { ok: true }
		: { ok: false, problem: `Nothing was written. ${written.reason}` };
};
