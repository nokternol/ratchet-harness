import type { FileChange } from "./execution-types.ts";

/** How many lines at the start of both are the same. */
const sameAtStart = (a: readonly string[], b: readonly string[]): number => {
	const differs = a.findIndex((line, i) => line !== b[i]);
	return differs === -1 ? a.length : differs;
};

const rangeOf = ({ path, before, after }: FileChange): string[] => {
	const old = (before ?? "").split("\n");
	const now = after.split("\n");
	const start = sameAtStart(now, old);
	const end = sameAtStart(
		now.slice(start).reverse(),
		old.slice(start).reverse(),
	);
	const last = now.length - end;
	return last > start ? [`${path}:${start + 1}-${last}`] : [];
};

export const changedLines = (changes: readonly FileChange[]): string[] =>
	changes.flatMap(rangeOf);
