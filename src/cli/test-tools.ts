import type { LanguagePack } from "../core/index.ts";
import {
	type GateSetup,
	type RunTool,
	runChecks,
	withLock,
} from "../gates/index.ts";
import { repoFiles } from "../git/index.ts";
import type { testWriter } from "../test-writer/index.ts";

/** What writing tests needs, under the same lock as every other check. */
export const testTools = ({
	packFor,
	runTool,
	repoRoot,
	lockName,
}: {
	readonly packFor: (setup: GateSetup) => LanguagePack;
	readonly runTool: RunTool;
	readonly repoRoot: string;
	readonly lockName: string;
}): Pick<
	Parameters<typeof testWriter>[0],
	"repoRoot" | "repoFiles" | "check" | "runTests" | "testText" | "advice"
> => {
	const packIn = (files: readonly string[]) =>
		packFor({
			runTool,
			scope: { kind: "changed", files },
			pendingOracles: [],
			changedLines: [],
		});
	const { testText, advice } = packIn([]);
	return {
		repoRoot,
		testText,
		advice,
		repoFiles: () => repoFiles(runTool, repoRoot),
		check: (files) =>
			runChecks({
				gates: packIn(files).gates,
				wanted: (["build", "lint"] as const).filter(
					(stage) => !packIn(files).notUsed?.includes(stage),
				),
				repoRoot,
				oraclePaths: [],
				lockName,
			}),
		runTests: async (file) => {
			const { runTests } = packIn([file]);
			if (!runTests)
				throw new Error(
					'The plan needs tests written, so ratchet.json must say how to run one test file: give the test check a "runOne"',
				);
			return withLock(lockName, () => runTests(repoRoot, file));
		},
	};
};
