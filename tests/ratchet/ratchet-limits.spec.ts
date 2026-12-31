import { expect, it } from "vitest";
import { RatchetController } from "../../src/ratchet/ratchet-controller.ts";
import type { RatchetRules } from "../../src/ratchet/ratchet-types.ts";
import { aPacket } from "../support/a-packet.ts";
import { kindsAfter, rules, stepsAfter } from "../support/a-ratchet.ts";

const aRatchet = (telling: Partial<RatchetRules> = {}) =>
	new RatchetController(rules(telling));

const better = (from: number) =>
	Array.from({ length: from }, (_, i) =>
		aPacket(`f${from}-${i}`, { count: from - i }),
	);
const a = aPacket("a");
const tooHard = async () =>
	({ kind: "ESCALATE_TIER", reason: "Too hard" }) as const;

it("moves up after the tries allowed, even when it is getting nearer", async () => {
	expect(await kindsAfter(aRatchet({ maxIterations: 3 }), better(3))).toEqual([
		"RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
		"ESCALATE_TIER",
	]);
});

it("counts the tries before a mend too", async () => {
	expect(await kindsAfter(aRatchet({ maxIterations: 3 }), [a, a, a])).toEqual([
		"RETRY_SAME_TIER",
		"PATCH_AND_RETRY_SAME_TIER",
		"ESCALATE_TIER",
	]);
});

it("gives the next tier all its tries", async () => {
	const ratchet = aRatchet({ maxIterations: 3, diagnose: tooHard });
	expect(await kindsAfter(ratchet, [a, a, ...better(3)])).toEqual([
		"RETRY_SAME_TIER",
		"ESCALATE_TIER",
		"RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
		"ABORT",
	]);
});

it("moves up when it stalls with no mends left", async () => {
	expect(
		await kindsAfter(aRatchet({ maxTriagePatches: 1 }), [a, a, a, a]),
	).toEqual([
		"RETRY_SAME_TIER",
		"PATCH_AND_RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
		"ESCALATE_TIER",
	]);
});

it("does not pay for a diagnosis it could not use", async () => {
	const diagnose = async () => {
		throw new Error("A model was asked");
	};
	const steps = await stepsAfter(aRatchet({ maxTriagePatches: 0, diagnose }), [
		a,
		a,
	]);
	expect(steps[1]?.kind).toBe("ESCALATE_TIER");
});

it("stops, with the reason, when no tier is left", async () => {
	const steps = await stepsAfter(
		aRatchet({ tiersAbove: 0, diagnose: tooHard }),
		[a, a],
	);
	expect(steps[1]).toEqual({ kind: "ABORT", reason: "Too hard" });
});

it("moves up one tier at a time", async () => {
	const ratchet = aRatchet({ tiersAbove: 2, diagnose: tooHard });
	const kinds = await kindsAfter(ratchet, [a, a, a, a, a, a]);
	expect(kinds.filter((kind) => kind !== "RETRY_SAME_TIER")).toEqual([
		"ESCALATE_TIER",
		"ESCALATE_TIER",
		"ABORT",
	]);
});

it("says that it ran out of tries", async () => {
	const steps = await stepsAfter(aRatchet({ maxIterations: 1 }), [a]);
	expect(steps[0]).toMatchObject({ reason: expect.stringMatching(/tries/) });
});

it("says that it ran out of mends", async () => {
	const steps = await stepsAfter(aRatchet({ maxTriagePatches: 0 }), [a, a]);
	expect(steps[1]).toMatchObject({ reason: expect.stringMatching(/stuck/) });
});

it.each([
	["tries", { maxIterations: 1 }, [a]],
	["mends", { maxTriagePatches: 0 }, [a, a]],
])("stops when the last tier runs out of %s", async (_, limit, failures) => {
	const kinds = await kindsAfter(
		aRatchet({ tiersAbove: 0, ...limit }),
		failures,
	);
	expect(kinds.at(-1)).toBe("ABORT");
});
