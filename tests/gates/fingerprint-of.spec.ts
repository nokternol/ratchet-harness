import { expect, it } from "vitest";
import { fingerprintOf } from "../../src/gates/fingerprint.ts";
import { aFailure } from "../support/a-failure.ts";

const wrongType = aFailure({ code: "TS2322" });
const noModule = aFailure({ code: "TS2307" });

it("is the same whatever order the tool reports in", () => {
	expect(fingerprintOf([wrongType, noModule])).toBe(
		fingerprintOf([noModule, wrongType]),
	);
});

it("is the same when a failure only moves to another line", () => {
	expect(fingerprintOf([aFailure({ line: 1 })])).toBe(
		fingerprintOf([aFailure({ line: 9 })]),
	);
});

it("changes when one of two equal failures is mended", () => {
	expect(fingerprintOf([wrongType, wrongType])).not.toBe(
		fingerprintOf([wrongType]),
	);
});

it("is 16 hex characters", () => {
	expect(fingerprintOf([wrongType])).toMatch(/^[a-f0-9]{16}$/);
});

it.each([
	{ part: "stage", changed: aFailure({ stage: "lint" }) },
	{ part: "file", changed: aFailure({ file: "src/other.ts" }) },
	{ part: "code", changed: aFailure({ code: "TS1" }) },
	{ part: "message", changed: aFailure({ message: "Another fault." }) },
])("changes when a failure's $part changes", ({ changed }) => {
	expect(fingerprintOf([changed])).not.toBe(fingerprintOf([aFailure()]));
});
