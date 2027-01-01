import type { z } from "zod";
import { textIn } from "../disk/index.ts";
import { PlanProblemKind, type PlanResult } from "./plan-problem.ts";
export const readJson = <T>(
	file: string,
	schema: z.ZodType<T>,
): PlanResult<T> => {
	try {
		const text = textIn(file);
		if (text === undefined) throw new Error("There is no such file");
		return {
			ok: true,
			value: schema.parse(JSON.parse(text)),
		};
	} catch (error) {
		return {
			ok: false,
			problems: [
				{
					kind: PlanProblemKind.unreadable,
					where: file,
					message: error instanceof Error ? error.message : String(error),
				},
			],
		};
	}
};
