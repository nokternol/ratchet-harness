import { expect, it } from "vitest";
import { distinctFailures } from "../../src/gates/distinct-failures.ts";
import { aFailure } from "../support/a-failure.ts";

const first = aFailure({ line: 1 });
const lower = aFailure({ line: 2 });

it.each([
	{ given: "the same failure twice", failures: [first, first], kept: [first] },
	{
		given: "the same failure on two lines",
		failures: [first, lower],
		kept: [first, lower],
	},
	{
		given: "a repeat after another failure",
		failures: [lower, first, lower],
		kept: [lower, first],
	},
])("keeps each failure once: $given", ({ failures, kept }) => {
	expect(distinctFailures(failures)).toEqual(kept);
});
