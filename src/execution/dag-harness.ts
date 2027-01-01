import type { CompiledSlice, ExecutionPlan } from "../core/index.ts";
import { type SliceOutcome, SliceStatus } from "./execution-types.ts";

export const runDagHarness = async (run: {
	readonly plan: ExecutionPlan;
	/** Slices that are known to pass, which are not built. */
	readonly passing?: readonly string[];
	/** The one slice to build. The rest are left as they are. */
	readonly only?: string | undefined;
	readonly build: (
		slice: CompiledSlice,
		pendingOracles: readonly string[],
	) => Promise<SliceOutcome>;
	readonly onOutcome?: (id: string, outcome: SliceOutcome) => void;
}): Promise<{ readonly id: string; readonly outcome: SliceOutcome }[]> => {
	const slices = new Map(run.plan.slices.map((slice) => [slice.id, slice]));
	const outcomes = new Map<string, SliceOutcome>(
		run.passing?.map((id) => [id, { status: SliceStatus.alreadyPassing }]),
	);
	const report: { id: string; outcome: SliceOutcome }[] = [];

	for (const id of run.plan.execution_order) {
		if (run.only !== undefined && id !== run.only) continue;
		const slice = slices.get(id);
		if (slice === undefined) continue;

		const failedDependency = slice.depends_on.find(
			(dependency) =>
				outcomes.get(dependency)?.status !== SliceStatus.passed &&
				outcomes.get(dependency)?.status !== SliceStatus.alreadyPassing,
		);
		const outcome: SliceOutcome =
			outcomes.get(id) ??
			(failedDependency === undefined
				? await run.build(
						slice,
						run.plan.execution_order
							.filter((pendingId) => {
								if (pendingId === id) return false;
								const pendingOutcome = outcomes.get(pendingId);
								return (
									pendingOutcome?.status !== SliceStatus.passed &&
									pendingOutcome?.status !== SliceStatus.alreadyPassing
								);
							})
							.flatMap(
								(pendingId) =>
									slices.get(pendingId)?.harness.readonly_oracle_paths ?? [],
							),
					)
				: { status: SliceStatus.skipped, needs: failedDependency });

		outcomes.set(id, outcome);
		const result = { id, outcome };
		report.push(result);
		run.onOutcome?.(id, outcome);
	}

	return report;
};
