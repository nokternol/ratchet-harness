import { z } from "zod";

const HeadlineSchema = z.object({
	name: z.string(),
	source: z.enum(["said", "found", "guess"]),
});

/** The plan as headlines of what it does, so that nobody has to read it whole. */
const ShortSchema = z.object({
	/** What is different from when the owner last looked. */
	changes: z
		.object({
			gone: z.array(z.string()),
			added: z.array(HeadlineSchema),
			altered: z.array(z.string()),
			leftOut: z.array(z.string()),
			takenUp: z.array(z.string()),
			otherLines: z.number().int(),
			/** Questions that are new, and those that will not be asked now. */
			asked: z.array(z.string()),
			notAsked: z.array(z.string()),
		})
		.optional(),
	/** What needs them after this. */
	questions: z.array(z.string()),
	guesses: z.array(z.string()),
	/** What they said, or what the project says already. */
	settled: z.array(HeadlineSchema),
	leftOut: z.array(z.string()),
});
export type Short = z.infer<typeof ShortSchema>;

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
	short: ShortSchema.optional(),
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
	/** What the agent, or another model, is doing while nothing waits for the owner. */
	z.object({ type: z.literal("PROGRESS"), text: z.string() }),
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
