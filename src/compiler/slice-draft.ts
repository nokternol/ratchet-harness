import { z } from "zod";
import { CompiledSliceSchema, GateStageSchema } from "../core/index.ts";

const { harness, ...rest } = CompiledSliceSchema.omit({
	complexity: true,
}).shape;

/**
 * A slice as its author writes it. The compiler works out the grade, and from it the least the slice is held to,
 * so a draft that brings its own is refused. It may name more gates, never fewer.
 */
export const SliceDraftSchema = z.strictObject({
	...rest,
	harness: z.strictObject({
		...harness.omit({ max_ratchet_iterations: true, mutation_threshold: true })
			.shape,
		gates: z.array(GateStageSchema).default([]),
	}),
});
export type SliceDraft = z.infer<typeof SliceDraftSchema>;
