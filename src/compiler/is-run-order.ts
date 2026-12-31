import type { SliceDraft } from "./slice-draft.ts";
export const isRunOrder = (
	order: readonly string[],
	slices: readonly SliceDraft[],
): boolean =>
	order.length === slices.length &&
	slices.every(
		({ id, depends_on }) =>
			order.includes(id) &&
			depends_on.every(
				(n) => order.includes(n) && order.indexOf(n) < order.indexOf(id),
			),
	);
