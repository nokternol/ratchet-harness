import { expect, it } from "vitest";
import { checkOnce } from "../../src/gates/check-once.ts";
import { aFailedResult, aMemory } from "../support/a-gate.ts";

const pass = { passed: true as const };

/** Gates that count how often they run. */
const counted = () => {
	const gates = { runs: 0, run: async () => pass };
	gates.run = async () => {
		gates.runs++;
		return pass;
	};
	return gates;
};
const keyOf = async () => "same code";

it("gives the saved result the second time", async () => {
	const results = aMemory({ "same code": aFailedResult() });
	const { run } = counted();
	expect(await checkOnce({ keyOf, results, run, fresh: false })).toEqual(
		aFailedResult(),
	);
});

it("does not run the gates when it has a saved result", async () => {
	const gates = counted();
	const results = aMemory({ "same code": pass });
	await checkOnce({ keyOf, results, run: gates.run, fresh: false });
	expect(gates.runs).toBe(0);
});

it("saves the result of a run", async () => {
	const results = aMemory();
	await checkOnce({ keyOf, results, run: counted().run, fresh: false });
	expect(await results.get("same code")).toEqual(pass);
});

it("runs again when told to", async () => {
	const gates = counted();
	const results = aMemory({ "same code": pass });
	await checkOnce({ keyOf, results, run: gates.run, fresh: true });
	expect(gates.runs).toBe(1);
});

it("saves nothing when a tool is broken", async () => {
	const results = aMemory();
	const run = () => Promise.reject(new Error("broken"));
	await checkOnce({ keyOf, results, run, fresh: false }).catch(() => undefined);
	expect(await results.get("same code")).toBeUndefined();
});
