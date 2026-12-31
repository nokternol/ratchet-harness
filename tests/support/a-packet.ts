import type { FailurePacket, GateStage } from "../../src/core/contracts.ts";
import { aFailure } from "./a-failure.ts";

/** A failed check whose fingerprint is its name: one failure in the build, unless told otherwise. */
export const aPacket = (
	fingerprint: string,
	{
		stage = "build",
		count = 1,
	}: { readonly stage?: GateStage; readonly count?: number } = {},
): FailurePacket => ({
	stage,
	fingerprint,
	total_count: count,
	truncated_count: count - 1,
	items: [aFailure({ stage, message: `Failure ${fingerprint}` })],
});
