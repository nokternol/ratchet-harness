import type { FailurePacket } from "../../src/core/contracts.ts";
import type {
	RatchetRules,
	RatchetStep,
} from "../../src/ratchet/ratchet-types.ts";

export const aMend: RatchetStep = {
	kind: "PATCH_AND_RETRY_SAME_TIER",
	patch: { kind: "SHOW_FILES", paths: ["src/money.ts"] },
};

/** Rules with room to spare, where every stall is for want of a file, unless told otherwise. */
export const rules = (telling: Partial<RatchetRules> = {}): RatchetRules => ({
	maxIterations: 10,
	maxTriagePatches: 5,
	tiersAbove: 1,
	diagnose: async () => aMend,
	...telling,
});

type Ratchet = {
	readonly afterFailure: (failure: FailurePacket) => Promise<RatchetStep>;
};

/** The step after each of these failures, in turn. */
export const stepsAfter = async (
	ratchet: Ratchet,
	failures: readonly FailurePacket[],
) => {
	const steps: RatchetStep[] = [];
	for (const failure of failures)
		steps.push(await ratchet.afterFailure(failure));
	return steps;
};

export const kindsAfter = async (
	ratchet: Ratchet,
	failures: readonly FailurePacket[],
) => (await stepsAfter(ratchet, failures)).map(({ kind }) => kind);
