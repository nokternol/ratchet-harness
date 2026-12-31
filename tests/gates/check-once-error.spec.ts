import { expect, it } from "vitest";
import { UnreliableCheckError } from "../../src/gates/broken-tool.ts";
import { checkOnce } from "../../src/gates/check-once.ts";
import { aFailedResult, aMemory } from "../support/a-gate.ts";

const run = async () => aFailedResult();
const results = () => aMemory({ before: { passed: true } });

it("throws an error of its own kind", async () => {
	const keyOf = async () => "before";
	await expect(
		checkOnce({ keyOf, results: results(), run, fresh: true }),
	).rejects.toBeInstanceOf(UnreliableCheckError);
});
