import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { GateResultSchema } from "./gate-result-schema.ts";

export type GateResult = z.infer<typeof GateResultSchema>;

export type SavedResults = {
	readonly get: (key: string) => Promise<GateResult | undefined>;
	readonly put: (key: string, result: GateResult) => Promise<void>;
};

export const savedResults = (folder: string): SavedResults => {
	const get = async (key: string): Promise<GateResult | undefined> => {
		const path = join(folder, `${key}.json`);
		if (!existsSync(path)) {
			return undefined;
		}
		try {
			const text = readFileSync(path, "utf-8");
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
		const path = join(folder, `${key}.json`);
		mkdirSync(folder, { recursive: true });
		writeFileSync(path, JSON.stringify(result));
	};

	return { get, put };
};
