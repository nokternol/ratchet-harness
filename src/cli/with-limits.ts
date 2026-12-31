import type { ComplexityGrade, ExecutionPlan, Limits } from "../core/index.ts";

const SHORT = {
	T1_MECHANICAL: "T1",
	T2_INTEGRATION: "T2",
	T3_ARCHITECTURAL: "T3",
} as const satisfies Record<ComplexityGrade, string>;

/** The plan held to the project's own limits, where it sets any. */
export const withLimits = (
	plan: ExecutionPlan,
	{ tries, mutationScore }: Limits = {},
): ExecutionPlan => ({
	...plan,
	slices: plan.slices.map((slice) => {
		const grade = SHORT[slice.complexity];
		const most = tries?.[grade];
		const least = mutationScore?.[grade];
		const isMutated = slice.harness.mutation_threshold !== undefined;
		return {
			...slice,
			harness: {
				...slice.harness,
				...(most !== undefined && { max_ratchet_iterations: most }),
				...(least !== undefined && isMutated && { mutation_threshold: least }),
			},
		};
	}),
});

/** Files that the plan would have a model write, though the project protects them. */
export const protectedWrites = (
	paths: readonly string[],
	protects: readonly string[],
	matches: (path: string, glob: string) => boolean,
): string[] =>
	paths.filter((path) => protects.some((one) => matches(path, one)));
