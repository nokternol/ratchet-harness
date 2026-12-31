import type { FailureItem, FailurePacket } from "../core/index.ts";
import { distinctFailures } from "./distinct-failures.ts";
import { fingerprintOf } from "./fingerprint.ts";
import { sortFailures } from "./sort-failures.ts";

export const buildFailurePacket = (
	stage: string,
	failures: readonly FailureItem[],
): FailurePacket => {
	const all = sortFailures(distinctFailures(failures));
	const items = all.slice(0, 15);
	const total_count = all.length;
	const truncated_count = total_count - items.length;

	return {
		stage,
		fingerprint: fingerprintOf(all),
		total_count,
		truncated_count,
		items,
	};
};
