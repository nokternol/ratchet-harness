import type { FailurePacket } from "../core/index.ts";

const hasRepeatedFingerprint = (
	failures: readonly FailurePacket[],
): boolean => {
	const seen = new Set<string>();
	for (const packet of failures) {
		if (seen.has(packet.fingerprint)) return true;
		seen.add(packet.fingerprint);
	}
	return false;
};

const isNoNearerInLastThree = (failures: readonly FailurePacket[]): boolean => {
	const [first, second, third] = failures.slice(-3);
	if (!third || !second || !first) return false;
	const sameStage =
		first.stage === second.stage && second.stage === third.stage;
	return (
		sameStage &&
		second.total_count >= first.total_count &&
		third.total_count >= second.total_count
	);
};

export const isStalled = (failures: readonly FailurePacket[]): boolean =>
	hasRepeatedFingerprint(failures) || isNoNearerInLastThree(failures);
