import { expect, it } from "vitest";
import { checkOnce } from "../../src/gates/check-once.ts";
import { aFailedResult, aMemory } from "../support/a-gate.ts";

const run = async () => aFailedResult();
const results = () => aMemory({ before: { passed: true } });

it("gives the failure when the files changed during the run", async () => {
	const keys = ["before"];
	const keyOf = async () => keys.shift() ?? "after";
	expect(
		await checkOnce({ keyOf, results: results(), run, fresh: true }),
	).toEqual(aFailedResult());
});
