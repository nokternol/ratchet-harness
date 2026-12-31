import type { ExecutionPlan, GateStage, LanguagePack } from "../core/index.ts";

/** The plan without the checks that the project does without, and a line for each one that a slice asked for. */
export const withoutUnused = (
	plan: ExecutionPlan,
	notUsed: LanguagePack["notUsed"] = [],
): { readonly plan: ExecutionPlan; readonly leftOut: readonly string[] } => {
	/** With no test to judge it, every slice would pass with nothing built. */
	if (notUsed.includes("test"))
		throw new Error("The test check may not be switched off");
	const asking = (stage: GateStage) =>
		plan.slices.filter(({ harness }) => harness.gates.includes(stage));
	return {
		plan: {
			...plan,
			slices: plan.slices.map((slice) => ({
				...slice,
				harness: {
					...slice.harness,
					gates: slice.harness.gates.filter((one) => !notUsed.includes(one)),
				},
			})),
		},
		leftOut: notUsed
			.filter((stage) => asking(stage).length > 0)
			.map(
				(stage) =>
					`No ${stage} check, as this project does without it: ${asking(stage)
						.map(({ id }) => id)
						.join(", ")}`,
			),
	};
};
