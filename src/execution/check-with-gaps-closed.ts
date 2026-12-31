import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { CompiledSlice, FailurePacket } from "../core/index.ts";
import type { GateResult } from "../gates/index.ts";
import type { SliceBuild } from "./execution-types.ts";
import { PACE } from "./pace.ts";

/** Adds a test file for what the slice's tests let through, and gives its path. Nothing, when there is no more to add. */
export type AddTests = (
	slice: CompiledSlice,
	survivors: FailurePacket,
	tests: readonly string[],
) => Promise<string | undefined>;

/** A builder may not change its tests, so a mutant that they let through is first a fault of the tests. */
export const checkWithGapsClosed = (
	check: SliceBuild["check"],
	slice: CompiledSlice,
	repoRoot: string,
	addTests: AddTests,
) => {
	const added: string[] = [];
	const textOf = (path: string): string | undefined => {
		const fullPath = join(repoRoot, path);
		return existsSync(fullPath) ? readFileSync(fullPath, "utf8") : undefined;
	};
	const asAdded = new Map<string, string | undefined>();
	let rounds = 0;
	const closeOne = async (survivors: FailurePacket): Promise<boolean> => {
		if (rounds >= PACE.gapRounds) return false;
		rounds += 1;
		const tests = [...slice.harness.readonly_oracle_paths, ...added];
		/** When no test can be had, the builder is told of the mutants as before. */
		const file = await addTests(slice, survivors, tests).catch(() => undefined);
		if (file) {
			added.push(file);
			asAdded.set(file, textOf(file));
		}
		return file !== undefined;
	};
	return {
		added,
		check: async (
			changes: Parameters<SliceBuild["check"]>[0],
		): Promise<GateResult> => {
			let result = await check(changes);
			while (
				!result.passed &&
				result.packet.stage === "mutation" &&
				(await closeOne(result.packet))
			)
				result = await check(changes);
			return result;
		},
		/** Takes the tests away again, for a slice that was not built. One that somebody has changed since is theirs. */
		undo: () => {
			for (const [path, text] of asAdded)
				if (textOf(path) === text)
					rmSync(join(repoRoot, path), { force: true });
		},
	};
};
