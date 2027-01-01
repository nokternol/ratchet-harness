import { createHash } from "node:crypto";
import { z } from "zod";
import {
	ask,
	type CompiledSlice,
	type ExecutionPlan,
	type LlmClient,
} from "../core/index.ts";
import { compileSlices } from "./compile-slices.ts";
import { CUT_PROMPT } from "./cut-prompt.ts";
import { PlanIdSchema } from "./plan-files.ts";

const CutSchema = z.object({
	plan_id: PlanIdSchema,
	slices: z.array(z.unknown()),
});

export const cutPlan = async (request: {
	readonly model: LlmClient;
	readonly plan: string;
	readonly receipt: string;
	readonly repoFiles: readonly string[];
	readonly maxRetries: number;
	/** Anything else that is wrong with these slices, for the model to mend. */
	readonly problemsWith?: (slices: readonly CompiledSlice[]) => string[];
}): Promise<
	| { readonly ok: true; readonly value: ExecutionPlan }
	| { readonly ok: false; readonly problem: string }
> => {
	const { model, plan, receipt, repoFiles } = request;
	const base = `Plan:\n${plan}\n\nReceipt:\n${receipt}\n\nRepo files:\n${repoFiles.join("\n")}`;
	let problem = "";
	let previousReply = "";
	for (let attempt = 0; attempt <= request.maxRetries; attempt += 1) {
		const cut = await ask(
			model,
			{
				system: CUT_PROMPT,
				user: problem
					? `${base}\n\nPrevious cut:\n${previousReply}\n\nThe previous cut failed: ${problem}\nPlease cut the plan again.`
					: base,
			},
			CutSchema,
			{ isVerdict: true },
		);
		const { reply } = cut;
		if (!cut.ok) {
			previousReply = reply;
			problem = cut.problem;
			continue;
		}

		const compiled = compileSlices(cut.value.slices);
		if (!compiled.ok) {
			previousReply = reply;
			problem = JSON.stringify(compiled.problems);
			continue;
		}
		const others = request.problemsWith?.(compiled.value.slices) ?? [];
		if (others.length > 0) {
			previousReply = reply;
			problem = others.join("\n");
			continue;
		}

		return {
			ok: true,
			value: {
				plan_id: cut.value.plan_id,
				receipt_sha256: createHash("sha256").update(receipt).digest("hex"),
				...compiled.value,
			},
		};
	}
	return { ok: false, problem };
};
