import { expect, it } from "vitest";
import { ranOutOfTime } from "../../src/packs/typescript/ran-out-of-time.ts";
import { aTestFile } from "../support/a-gate.ts";

it.each([
	{ message: "The request timed out", slow: false },
	{ message: "the page timed out in 30 seconds", slow: false },
	{ message: "expected 'Test timed out in 5ms.' to be empty", slow: false },
	{ message: "Test timed out in 5000ms.\nLonger than expected?", slow: true },
	{ message: "Hook timed out in 10000ms.\nLonger than expected?", slow: true },
])("gives $slow for: $message", ({ message, slow }) => {
	const errors = [{ name: "Error", message }];
	const tests = [{ name: "loads", state: "failed" as const, errors }];
	expect(ranOutOfTime({ files: [aTestFile({ tests })] })).toBe(slow);
});
