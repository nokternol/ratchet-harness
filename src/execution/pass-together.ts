import type { CompiledSlice } from "../core/index.ts";
import type { GateResult } from "../gates/index.ts";
import { PACE } from "./pace.ts";

/** Leaves out each slice that needs one which is not here. */
const withTheirNeeds = (slices: readonly CompiledSlice[]): CompiledSlice[] => {
	const ids = new Set(slices.map(({ id }) => id));
	const kept = slices.filter(({ depends_on }) =>
		depends_on.every((id) => ids.has(id)),
	);
	return kept.length === slices.length ? kept : withTheirNeeds(kept);
};

/** Finds the slices that pass already with one check of them all. Those that a failure names are left out, and the rest checked again. */
export const passTogether = async (
	slices: readonly CompiledSlice[],
	check: (slices: readonly CompiledSlice[]) => Promise<GateResult>,
): Promise<readonly CompiledSlice[]> => {
	let left = withTheirNeeds(slices);
	for (
		let round = 0;
		round < PACE.togetherRounds && left.length > 1;
		round += 1
	) {
		let result: GateResult;
		try {
			result = await check(left);
		} catch {
			/** Each slice's own check then says what is broken. */
			return [];
		}
		if (result.passed) return left;
		const failed = new Set(result.packet.items.map(({ file }) => file));
		const others = withTheirNeeds(
			left.filter(
				({ harness }) =>
					![
						...harness.readonly_oracle_paths,
						...harness.allowed_write_globs,
					].some((path) => failed.has(path)),
			),
		);
		if (others.length === left.length) return [];
		left = others;
	}
	return [];
};
