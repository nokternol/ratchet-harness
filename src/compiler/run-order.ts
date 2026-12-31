import type { SliceDraft } from "./slice-draft.ts";
export const runOrder = (slices: readonly SliceDraft[]): string[] => {
	const taken: string[] = [];
	for (;;) {
		const next = slices.find(
			({ id, depends_on }) =>
				!taken.includes(id) && depends_on.every((n) => taken.includes(n)),
		);
		if (next === undefined) return taken;
		taken.push(next.id);
	}
};
