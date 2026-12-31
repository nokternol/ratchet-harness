import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { CompiledSlice } from "../core/index.ts";
import type { FileChange, TryRecord } from "../execution/index.ts";

interface Kept {
	readonly slice: CompiledSlice;
	readonly tries: TryRecord[];
}

/** Keeps every try of one run: in memory for the look back, and on disk for people. */
export const openRunLog = (
	folder: string,
	modelName: (slice: CompiledSlice, tier: number) => string,
) => {
	const kept = new Map<string, Kept>();
	const works = new Map<string, string>();
	let problem: string | undefined;
	return {
		folder,
		keep(slice: CompiledSlice, record: TryRecord): void {
			const entry = kept.get(slice.id) ?? { slice, tries: [] };
			entry.tries.push(record);
			kept.set(slice.id, entry);
			try {
				const line = {
					at: new Date().toISOString(),
					model: modelName(slice, record.tier),
					...record,
				};
				/** It holds the project's code, so only its owner may read it. */
				mkdirSync(folder, { recursive: true, mode: 0o700 });
				appendFileSync(
					join(folder, `${slice.id}.jsonl`),
					`${JSON.stringify(line)}\n`,
					{ mode: 0o600 },
				);
			} catch (error) {
				problem = error instanceof Error ? error.message : String(error);
			}
		},
		/** Keeps the work of a slice that stopped, as the project does not. */
		keepWork(id: string, work: readonly FileChange[]): void {
			if (work.length === 0) return;
			try {
				for (const { path, after } of work) {
					const file = join(folder, id, path);
					mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
					writeFileSync(file, after, { mode: 0o600 });
				}
				works.set(id, join(folder, id));
			} catch (error) {
				problem = error instanceof Error ? error.message : String(error);
			}
		},
		/** Where the work of a stopped slice is, if it left any. */
		workOf: (id: string): string | undefined => works.get(id),
		all: (): readonly Kept[] => [...kept.values()],
		/** Why the log is not all on disk, if it is not. */
		problem: () => problem,
	};
};
