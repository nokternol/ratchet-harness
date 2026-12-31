import type { z } from "zod";
import { BrokenToolError } from "./broken-tool.ts";

export const readReport = <T>(
	tool: string,
	text: string | undefined,
	schema: z.ZodType<T>,
): T => {
	if (text === undefined) {
		throw new BrokenToolError(tool, "it gave no report");
	}

	try {
		const parsed = JSON.parse(text);
		const result = schema.parse(parsed);
		return result;
	} catch {
		throw new BrokenToolError(tool, "its report cannot be read");
	}
};
