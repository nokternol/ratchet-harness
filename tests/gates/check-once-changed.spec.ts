import { expect, it } from "vitest";
import { checkOnce } from "../../src/gates/check-once.ts";
import { aMemory } from "../support/a-gate.ts";

const pass = { passed: true as const };

const run = async () => pass;

/** Gives the key "before" the first time, and "after" from then on. */
const aChangingKey = () => {
	const keys = ["before"];
	return async () => keys.shift() ?? "after";
};

it("still gives the result", async () => {
	const keyOf = aChangingKey();
	const results = aMemory();
	expect(await checkOnce({ keyOf, results, run, fresh: false })).toEqual(pass);
});

it.each(["before", "after"])(
	"saves nothing under the key from %s the change",
	async (key) => {
		const results = aMemory();
		await checkOnce({ keyOf: aChangingKey(), results, run, fresh: false });
		expect(await results.get(key)).toBeUndefined();
	},
);
