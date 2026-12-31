import { expect, it } from "vitest";
import { formatMinimalFixTask } from "../../src/gates/fix-task.ts";
import { aFailure } from "../support/a-failure.ts";

const packet = {
	stage: "build" as const,
	fingerprint: "0123456789abcdef",
	total_count: 1,
	truncated_count: 0,
	items: [aFailure({ message: "Wrong type." })],
};
const noSource = () => undefined;

it("gives a failure's place, code and message", () => {
	expect(formatMinimalFixTask(packet, noSource)).toBe(
		"Failures from build: 1\n\nsrc/login.ts:1 TS2322\nWrong type.",
	);
});

it("shows the line of code that failed", () => {
	const sourceLine = (file: string, line: number) => `\t${file} at ${line};`;
	expect(formatMinimalFixTask(packet, sourceLine)).toBe(
		"Failures from build: 1\n\nsrc/login.ts:1 TS2322\nWrong type.\n> src/login.ts at 1;",
	);
});

it("gives the tool's own suggestion", () => {
	const items = [aFailure({ message: "Wrong type.", hint: "Use a number." })];
	expect(formatMinimalFixTask({ ...packet, items }, noSource)).toBe(
		"Failures from build: 1\n\nsrc/login.ts:1 TS2322\nWrong type.\nHint: Use a number.",
	);
});

it("leaves out a line number it does not have", () => {
	const items = [aFailure({ message: "Wrong type.", line: undefined })];
	expect(formatMinimalFixTask({ ...packet, items }, noSource)).toBe(
		"Failures from build: 1\n\nsrc/login.ts TS2322\nWrong type.",
	);
});

it("says how many failures are not shown", () => {
	const cut = { ...packet, total_count: 3, truncated_count: 2 };
	expect(formatMinimalFixTask(cut, noSource)).toBe(
		"Failures from build: 3\n\nsrc/login.ts:1 TS2322\nWrong type.\n\n2 more are not shown.",
	);
});
