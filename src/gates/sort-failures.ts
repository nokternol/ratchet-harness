import type { FailureItem } from "../core/index.ts";

const byText = (a: string, b: string): number => (a === b ? 0 : a < b ? -1 : 1);

export const sortFailures = (failures: readonly FailureItem[]): FailureItem[] =>
	[...failures].sort(
		(a, b) =>
			byText(a.file, b.file) ||
			(a.line ?? 0) - (b.line ?? 0) ||
			byText(a.code, b.code) ||
			byText(a.message, b.message),
	);
