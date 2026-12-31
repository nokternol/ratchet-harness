import { expect, it } from "vitest";
import { RatchetController } from "../../src/ratchet/ratchet-controller.ts";
import type { RatchetRules } from "../../src/ratchet/ratchet-types.ts";
import { aPacket } from "../support/a-packet.ts";
import { aMend, kindsAfter, rules, stepsAfter } from "../support/a-ratchet.ts";

const aRatchet = (telling: Partial<RatchetRules> = {}) =>
	new RatchetController(rules(telling));

const [a, b, c] = [aPacket("a"), aPacket("b"), aPacket("c")];
const neverAsked = async () => {
	throw new Error("A model was asked");
};

it("shows each failure once, without asking a model", async () => {
	const steps = await stepsAfter(aRatchet({ diagnose: neverAsked }), [a, b, a]);
	expect(steps[2]).toEqual({
		kind: "PATCH_AND_RETRY_SAME_TIER",
		patch: { kind: "SHOW_FAILURES", failures: [a, b] },
	});
});

it("does so when three differ and are no fewer", async () => {
	const steps = await stepsAfter(aRatchet({ diagnose: neverAsked }), [a, b, c]);
	expect(steps[2]).toMatchObject({ patch: { failures: [a, b, c] } });
});

it("asks a model the next time", async () => {
	const steps = await stepsAfter(aRatchet(), [a, b, a, a, b, a]);
	expect(steps[5]).toEqual(aMend);
});

it("asks a model at once when only one failure repeats", async () => {
	const steps = await stepsAfter(aRatchet(), [a, a]);
	expect(steps[1]).toEqual(aMend);
});

it("may do so again for the next tier's model", async () => {
	const diagnose = async () =>
		({ kind: "ESCALATE_TIER", reason: "Too hard" }) as const;
	expect(
		await kindsAfter(aRatchet({ diagnose }), [a, b, a, a, a, a, b, a]),
	).toEqual([
		"RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
		"PATCH_AND_RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
		"ESCALATE_TIER",
		"RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
		"PATCH_AND_RETRY_SAME_TIER",
	]);
});
