import { join } from "node:path";
import type { z } from "zod";
import { putText, textIn } from "../disk/index.ts";
import { GateResultSchema } from "./gate-result-schema.ts";

export type GateResult = z.infer<typeof GateResultSchema>;

export type SavedResults = {
	readonly get: (key: string) => Promise<GateResult | undefined>;
	readonly put: (key: string, result: GateResult) => Promise<void>;
};

export const savedResults = (folder: string): SavedResults => {
	const get = async (key: string): Promise<GateResult | undefined> => {
		try {
			const text = textIn(join(folder, `${key}.json`));
			if (text === undefined) return undefined;
			const parsed = JSON.parse(text);
			const result = GateResultSchema.safeParse(parsed);
			if (!result.success) {
				return undefined;
			}
			return result.data;
		} catch {
			return undefined;
		}
	};

	const put = async (key: string, result: GateResult): Promise<void> => {
		putText(join(folder, `${key}.json`), JSON.stringify(result));
	};

	return { get, put };
};
