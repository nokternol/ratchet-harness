import type { FailureItem } from "../core/index.ts";

export const distinctFailures = (
	failures: readonly FailureItem[],
): FailureItem[] => {
	const seen = new Set<string>();
	return failures.filter((f) => {
		const key = `${f.stage}:${f.file}:${f.line}:${f.code}:${f.message}`;
		if (seen.has(key)) {
			return false;
		}
		seen.add(key);
		return true;
	});
};
