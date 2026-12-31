import { z } from "zod";
import { AdviceSchema, ComplexityGradeSchema } from "../core/index.ts";

const Grade = ComplexityGradeSchema.enum;

const shared = {
	/** Sent to this model alone. */
	advice: z.array(AdviceSchema).optional(),
	name: z.string().trim().min(1),
	/** The hardest grade it may start. */
	starts: z.enum(["T1", "T2", "T3"]).transform(
		(short) =>
			({
				T1: Grade.T1_MECHANICAL,
				T2: Grade.T2_INTEGRATION,
				T3: Grade.T3_ARCHITECTURAL,
			})[short],
	),
};
/** A command the user has signed in to. With no model named, it uses its own default. */
const command = {
	...shared,
	model: z.string().min(1).optional(),
	effort: z.string().min(1).optional(),
};

/** One model the user has. A key is never written here: `key_env` names the variable that holds it. */
export const ModelEntrySchema = z.discriminatedUnion("via", [
	z.strictObject({
		via: z.literal("openai"),
		...shared,
		url: z.url(),
		model: z.string().min(1),
		key_env: z.string().min(1).optional(),
		/** What its maker advises, such as the temperature. Sent as it is with each message. */
		settings: z.record(z.string(), z.json()).optional(),
	}),
	z.strictObject({ via: z.literal("claude"), ...command }),
	z.strictObject({ via: z.literal("codex"), ...command }),
	z.strictObject({ via: z.literal("agy"), ...command }),
]);
export type ModelEntry = z.infer<typeof ModelEntrySchema>;
export type OpenAiEntry = Extract<ModelEntry, { via: "openai" }>;
export type CommandEntry = Exclude<ModelEntry, OpenAiEntry>;

/** The user's models, cheapest first. */
export const ModelListSchema = z.array(ModelEntrySchema).min(1);
