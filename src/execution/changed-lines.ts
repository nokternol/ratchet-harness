import type { FileChange } from "./execution-types.ts";

/** Above this many pairs of lines to compare, all between the first and last change counts as changed. */
const MOST_PAIRS = 4_000_000;

/** How many lines at the start of both are the same. */
const sameAtStart = (a: readonly string[], b: readonly string[]): number => {
	const differs = a.findIndex((line, i) => line !== b[i]);
	return differs === -1 ? a.length : differs;
};

/** Which lines of `now` are not in `old`, by their longest common run of lines in order. */
const isNew = (old: readonly string[], now: readonly string[]): boolean[] => {
	if (old.length * now.length > MOST_PAIRS) return now.map(() => true);
	const width = now.length + 1;
	/** The most lines in common from line i of old and line j of now to their ends. */
	const common = new Uint32Array((old.length + 1) * width);
	const at = (i: number, j: number) => common[i * width + j] ?? 0;
	for (let i = old.length - 1; i >= 0; i -= 1)
		for (let j = now.length - 1; j >= 0; j -= 1)
			common[i * width + j] =
				old[i] === now[j]
					? at(i + 1, j + 1) + 1
					: Math.max(at(i + 1, j), at(i, j + 1));
	let i = 0;
	return now.map((line, j) => {
		while (i < old.length && old[i] !== line && at(i + 1, j) >= at(i, j + 1))
			i += 1;
		if (i >= old.length || old[i] !== line) return true;
		i += 1;
		return false;
	});
};

/** Each run of changed lines by itself. One range over them all would have mutation testing judge, and wait for, code that nobody touched. */
const rangesOf = ({ path, before, after }: FileChange): string[] => {
	const old = (before ?? "").split("\n");
	const now = after.split("\n");
	const start = sameAtStart(now, old);
	const end = sameAtStart(
		now.slice(start).reverse(),
		old.slice(start).reverse(),
	);
	const changed = isNew(
		old.slice(start, old.length - end),
		now.slice(start, now.length - end),
	);
	const ranges: { from: number; to: number }[] = [];
	for (const [index, isChanged] of changed.entries()) {
		if (!isChanged) continue;
		const line = start + index + 1;
		const last = ranges.at(-1);
		if (last?.to === line - 1) last.to = line;
		else ranges.push({ from: line, to: line });
	}
	return ranges.map(({ from, to }) => `${path}:${from}-${to}`);
};

export const changedLines = (changes: readonly FileChange[]): string[] =>
	changes.flatMap(rangesOf);
