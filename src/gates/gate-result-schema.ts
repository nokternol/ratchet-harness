import { z } from "zod";
import { FailureItemSchema } from "../core/index.ts";
import type { GateResult } from "./gate-types.ts";

/** Reads a result back from disk. */
export const GateResultSchema: z.ZodType<GateResult> = z.discriminatedUnion(
	"passed",
	[
		z.object({ passed: z.literal(true) }),
		z.object({
			passed: z.literal(false),
			packet: z.object({
				stage: z.string(),
				fingerprint: z.string(),
				total_count: z.number(),
				truncated_count: z.number(),
				items: z.array(FailureItemSchema),
			}),
		}),
	],
);
