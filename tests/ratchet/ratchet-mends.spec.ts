import { expect, it } from "vitest";
import type { FailurePacket } from "../../src/core/contracts.ts";
import { RatchetController } from "../../src/ratchet/ratchet-controller.ts";
import type { RatchetRules } from "../../src/ratchet/ratchet-types.ts";
import { aPacket } from "../support/a-packet.ts";
import { aMend, kindsAfter, rules, stepsAfter } from "../support/a-ratchet.ts";

const aRatchet = (telling: Partial<RatchetRules> = {}) =>
	new RatchetController(rules(telling));

const [a, b] = [aPacket("a"), aPacket("b")];

it("tries again while the model is not stalled", async () => {
	expect(await kindsAfter(aRatchet(), [a, b])).toEqual([
		"RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
	]);
});

it("does as the diagnosis says once it is stalled", async () => {
	expect(await stepsAfter(aRatchet(), [a, a])).toEqual([
		{ kind: "RETRY_SAME_TIER" },
		aMend,
	]);
});

it("diagnoses from every failure so far, oldest first", async () => {
	const seen: (readonly FailurePacket[])[] = [];
	const diagnose = async (failures: readonly FailurePacket[]) => {
		seen.push([...failures]);
		return aMend;
	};
	await kindsAfter(aRatchet({ diagnose }), [a, a]);
	expect(seen).toEqual([[a, a]]);
});

it("gives a mend a fresh start", async () => {
	expect(await kindsAfter(aRatchet(), [a, a, a, a])).toEqual([
		"RETRY_SAME_TIER",
		"PATCH_AND_RETRY_SAME_TIER",
		"RETRY_SAME_TIER",
		"PATCH_AND_RETRY_SAME_TIER",
	]);
});

it("stops when the diagnosis says stop", async () => {
	const stop = { kind: "ABORT", reason: "The test is wrong" } as const;
	const steps = await stepsAfter(aRatchet({ diagnose: async () => stop }), [
		a,
		a,
	]);
	expect(steps[1]).toEqual(stop);
});
