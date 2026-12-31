import { readFileSync } from "node:fs";
import type { z } from "zod";
import { PlanProblemKind, type PlanResult } from "./plan-problem.ts";
export const readJson = <T>(
	file: string,
	schema: z.ZodType<T>,
): PlanResult<T> => {
	try {
		return {
			ok: true,
			value: schema.parse(JSON.parse(readFileSync(file, "utf8"))),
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
