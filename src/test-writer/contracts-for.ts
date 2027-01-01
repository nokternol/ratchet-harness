import { type CompiledSlice, matchesPath } from "../core/index.ts";
import type { TestList } from "./test-writer-types.ts";

type Contracts = TestList["contracts"];

/** What the plan agreed about the files that are this slice's to get right. */
export const contractsFor = (
	{ harness }: CompiledSlice,
	{ contracts, files }: TestList,
): {
	/** Those that its own tests judge. */
	readonly judged: Contracts;
	/** Those that it writes, and that no test of its own judges. */
	readonly unjudged: Contracts;
} => {
	const judges = new Set(
		harness.readonly_oracle_paths.flatMap(
			(test) => files.get(test)?.judges ?? [],
		),
	);
	const writes = (path: string): boolean =>
		harness.allowed_write_globs.some((glob) => matchesPath(path, glob));
	return {
		judged: new Map([...contracts].filter(([path]) => judges.has(path))),
		unjudged: new Map(
			[...contracts].filter(([path]) => !judges.has(path) && writes(path)),
		),
	};
};
