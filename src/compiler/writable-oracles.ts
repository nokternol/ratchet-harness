import { matchesPath } from "../core/index.ts";
import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";
import type { SliceDraft } from "./slice-draft.ts";
export const writableOracles = (slices: readonly SliceDraft[]): PlanProblem[] =>
	slices.flatMap((w) =>
		w.harness.allowed_write_globs.flatMap((glob) =>
			slices.flatMap((j) =>
				j.harness.readonly_oracle_paths
					.filter((o) => matchesPath(o, glob))
					.map((oracle) => ({
						kind: PlanProblemKind.writableOracle,
						writer: w.id,
						glob,
						judged: j.id,
						oracle,
					})),
			),
		),
	);
