import { z } from "zod";

/** What stands beside a decision's own words. */
export const BesideSchema = z.object({
	/** What was said about it, in the order it was said. */
	talk: z
		.array(
			z.object({
				from: z.enum(["owner", "agent"]),
				text: z.string(),
				/** The title of the other decision that it was said about. */
				about: z.string().optional(),
				/** The owner has not had it in view before. */
				isNew: z.literal(true).optional(),
			}),
		)
		.optional(),
	/** The places in the code that it rests on. */
	shows: z
		.array(
			z.object({
				path: z.string(),
				fromLine: z.number().int().optional(),
				toLine: z.number().int().optional(),
			}),
		)
		.optional(),
});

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
		/** The owner went there themselves, so they may want to go back. */
		asked: z.literal(true).optional(),
		/** Why the file cannot be shown. */
		problem: z.string().optional(),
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
		...BesideSchema.shape,
	}),
	/** The decision in view no longer waits for them, and why. */
	z.object({ type: z.literal("WITHDRAW"), text: z.string() }),
	z.object({
		type: z.literal("SHOW_NAME"),
		name: z.string(),
		/** The likely declarations first. */
		places: z.array(
			z.object({
				path: z.string(),
				line: z.number().int(),
				text: z.string(),
				declares: z.boolean(),
			}),
		),
		/** How many more places there are. */
		more: z.number().int(),
		/** Why the search did not work. */
		problem: z.string().optional(),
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
	z.object({
		type: z.literal("REQUEST_FILE"),
		path: z.string(),
		line: z.number().int().positive().optional(),
		toLine: z.number().int().positive().optional(),
	}),
	z.object({
		type: z.literal("FIND_NAME"),
		name: z.string().regex(/^[^\r\n\0]{1,100}$/),
	}),
	z.object({
		type: z.literal("OPEN_IN_EDITOR"),
		path: z.string(),
		line: z.number().int().optional(),
	}),
]);

export type HarnessCommand = z.infer<typeof HarnessCommandSchema>;
export type UiEvent = z.infer<typeof UiEventSchema>;
