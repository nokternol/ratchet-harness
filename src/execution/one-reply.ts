import { z } from "zod";
import { objectIn, readReply } from "../core/index.ts";
import type { Executor } from "./execution-types.ts";
import { ONE_REPLY_PROMPT } from "./executor-prompts.ts";

const replySchema = z.object({
	files: z.array(z.object({ path: z.string(), content: z.string() })).min(1),
});

export const oneReply: Executor = async ({ model, work, sandbox }) => {
	const reply = await model.complete({
		system: ONE_REPLY_PROMPT,
		user: work,
		jsonMode: true,
	});
	const reading = readReply(objectIn(reply), replySchema);
	if (!reading.ok) return reading;

	const refusals: string[] = [];
	for (const { path, content } of reading.value.files) {
		const result = sandbox.write(path, content);
		if (!result.ok) refusals.push(`${path}: ${result.reason}`);
	}
	const refused = refusals.join("\n");
	if (refusals.length === reading.value.files.length)
		return { ok: false, problem: refused };
	return refused ? { ok: true, refused } : { ok: true };
};
