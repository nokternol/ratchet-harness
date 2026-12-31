import { type ReadTestListResult, readTestList } from "./read-test-list.ts";

const JUDGES_LINE = /^\s*(?:[-*]\s+)?Judges:/im;

/** The tests a plan lists for the harness to write. A plan that never says what a test file judges lists none, whatever its headings, and brings its own test files. */
export const testListIn = (plan: string): ReadTestListResult =>
	JUDGES_LINE.test(plan)
		? readTestList(plan)
		: {
				ok: true,
				value: { contracts: new Map(), language: "", files: new Map() },
			};
