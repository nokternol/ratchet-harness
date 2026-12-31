import { expect, it } from "vitest";
import { checkOnce } from "../../src/gates/check-once.ts";
import { aFailedResult, aMemory } from "../support/a-gate.ts";

const pass = { passed: true as const };

const keyOf = async () => "same code";
const failed = aFailedResult();

it.each([
	{ before: "passed", now: "fails", saved: pass, result: failed },
	{ before: "failed", now: "passes", saved: failed, result: pass },
])(
	"names the failure when it $before before and now $now",
	async ({ saved, result }) => {
		const results = aMemory({ "same code": saved });
		await expect(
			checkOnce({ keyOf, results, run: async () => result, fresh: true }),
		).rejects.toThrow("src/a.ts: Wrong type.");
	},
);

it("gives the result when it is the same as before", async () => {
	const results = aMemory({ "same code": failed });
	expect(
		await checkOnce({ keyOf, results, run: async () => failed, fresh: true }),
	).toEqual(failed);
});
