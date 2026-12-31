import type { SliceDraft } from "./slice-draft.ts";
export const findCycle = (
	slices: readonly SliceDraft[],
): string[] | undefined => {
	const byId = new Map(slices.map((s) => [s.id, s]));
	const done = new Set<string>();
	const visit = (id: string, trail: string[]): string[] | undefined => {
		const at = trail.indexOf(id);
		if (at >= 0) return [...trail.slice(at), id];
		if (done.has(id)) return undefined;
		for (const need of byId.get(id)?.depends_on ?? []) {
			const ring = visit(need, [...trail, id]);
			if (ring) return ring;
		}
		done.add(id);
		return undefined;
	};
	for (const { id } of slices) {
		const ring = visit(id, []);
		if (ring) return ring;
	}
	return undefined;
};
