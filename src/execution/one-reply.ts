import { z } from "zod";
import { objectIn, readReply } from "../core/index.ts";
import { applyEdits } from "./apply-edits.ts";
import type { Executor, Sandbox, WriteResult } from "./execution-types.ts";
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

const save = (
	{ path, content, edits = [] }: FileReply,
	sandbox: Sandbox,
): WriteResult => {
	if (content !== undefined) return sandbox.write(path, content);
	const now = sandbox.read(path);
	if (!now.ok) return now;
	const edited = applyEdits(now.text, edits);
	return edited.ok ? sandbox.write(path, edited.text) : edited;
};

export const oneReply: Executor = async ({ model, work, sandbox }) => {
	const reply = await model.complete({
		system: ONE_REPLY_PROMPT,
		user: work,
		jsonMode: true,
	});
	const reading = readReply(objectIn(reply), replySchema);
	if (!reading.ok) return reading;

	const refusals: string[] = [];
	for (const file of reading.value.files) {
		const result = save(file, sandbox);
		if (!result.ok) refusals.push(`${file.path}: ${result.reason}`);
	}
	const refused = refusals.join("\n");
	if (refusals.length === reading.value.files.length)
		return { ok: false, problem: refused };
	return refused ? { ok: true, refused } : { ok: true };
};
