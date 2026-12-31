import { z } from "zod";

/** What the harness tells the window. */
export const HarnessCommandSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("SET_TREE"),
		rootName: z.string(),
		files: z.array(z.string()),
	}),
	z.object({
		type: z.literal("OPEN_FILE"),
		path: z.string(),
		content: z.string(),
		highlight: z
			.object({ fromLine: z.number().int(), toLine: z.number().int() })
			.optional(),
	}),
	z.object({
		type: z.literal("SHOW_DIFF"),
		path: z.string(),
		before: z.string(),
		after: z.string(),
	}),
	z.object({ type: z.literal("CLOSE_TAB"), path: z.string() }),
	z.object({
		type: z.literal("SET_DECISION"),
		/** Sent back with the answer, so that it can only belong to what was in view. */
		id: z.number().int(),
		index: z.number().int(),
		total: z.number().int(),
		title: z.string(),
		text: z.string(),
	}),
	z.object({ type: z.literal("SHUTDOWN") }),
]);

/** What the window tells the harness. */
export const UiEventSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("DECIDE"),
		id: z.number().int(),
		action: z.enum(["approve", "reply"]),
		text: z.string().optional(),
	}),
	z.object({ type: z.literal("REQUEST_FILE"), path: z.string() }),
	z.object({
		type: z.literal("OPEN_IN_EDITOR"),
		path: z.string(),
		line: z.number().int().optional(),
	}),
]);

export type HarnessCommand = z.infer<typeof HarnessCommandSchema>;
export type UiEvent = z.infer<typeof UiEventSchema>;
