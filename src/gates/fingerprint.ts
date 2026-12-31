import { createHash } from "node:crypto";
import type { FailureItem } from "../core/index.ts";

export const fingerprintOf = (failures: readonly FailureItem[]): string => {
	const parts = failures.map((f) =>
		JSON.stringify([f.stage, f.file, f.code, f.message]),
	);
	const sorted = parts.sort();
	const joined = sorted.join("\n");
	const hash = createHash("sha256").update(joined).digest("hex");
	return hash.slice(0, 16);
};
