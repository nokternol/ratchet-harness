import { createHash } from "node:crypto";
import type { CompiledSlice, ExecutionPlan } from "../core/index.ts";
import { compileSlices } from "./compile-slices.ts";

/** Makes a plan from parts that were cut before, with no model. Gives nothing when they no longer hold, so that they are cut afresh. */
export const adoptSlices = ({
	name,
	receipt,
	slices,
	problemsWith,
}: {
	readonly name: string;
	readonly receipt: string;
	readonly slices: readonly unknown[];
	readonly problemsWith: (slices: readonly CompiledSlice[]) => string[];
}): ExecutionPlan | undefined => {
	const compiled = compileSlices(slices);
	if (!compiled.ok || problemsWith(compiled.value.slices).length > 0)
		return undefined;
	return {
		plan_id: name,
		receipt_sha256: createHash("sha256").update(receipt).digest("hex"),
		...compiled.value,
	};
};
