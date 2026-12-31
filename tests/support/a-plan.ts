import { harnessFor } from "../../src/compiler/grade-rules.ts";
import {
	type CompiledSlice,
	CompiledSliceSchema,
	type ExecutionPlan,
} from "../../src/core/contracts.ts";
import { aDraft, type Telling } from "./a-draft.ts";

/** A valid compiled slice: a draft with its grade, T1 unless told otherwise. */
export const aSlice = ({
	complexity = "T1_MECHANICAL",
	...telling
}: Telling & {
	readonly complexity?: CompiledSlice["complexity"];
} = {}): CompiledSlice => {
	const draft = aDraft(telling);
	return CompiledSliceSchema.parse({
		...draft,
		complexity,
		harness: harnessFor(complexity, draft.harness),
	});
};

/** A valid plan of the given slices, run in the order given. */
export const aPlan = ({
	plan_id = "accounts",
	slices = [
		aSlice({ id: "login" }),
		aSlice({ id: "logout", needs: ["login"] }),
	],
}: {
	readonly plan_id?: string;
	readonly slices?: CompiledSlice[];
} = {}): ExecutionPlan => ({
	plan_id,
	receipt_sha256: "a".repeat(64),
	execution_order: slices.map(({ id }) => id),
	slices,
});
