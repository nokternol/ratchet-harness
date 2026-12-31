import { expect, it } from "vitest";
import { ranOutOfTime } from "../../src/packs/typescript/ran-out-of-time.ts";
import { aTestFile } from "../support/a-gate.ts";

const failedWith = (message: string) =>
	aTestFile({
		tests: [
			{ name: "saves", state: "failed", errors: [{ name: "Error", message }] },
		],
	});

it.each([
	{ message: "Test timed out in 5000ms.", slow: true },
	{ message: "Hook timed out in 10000ms.", slow: true },
	{ message: "expected 'Test timed out in 5ms' to be ''", slow: false },
])("gives $slow for a test that failed with: $message", ({ message, slow }) => {
	expect(ranOutOfTime({ files: [aTestFile(), failedWith(message)] })).toBe(
		slow,
	);
});

it("counts a set-up step of a whole file", () => {
	const errors = [{ name: "Error", message: "Hook timed out in 10000ms." }];
	expect(ranOutOfTime({ files: [aTestFile({ errors })] })).toBe(true);
});

it("gives false when every test passed", () => {
	expect(ranOutOfTime({ files: [aTestFile()] })).toBe(false);
});
