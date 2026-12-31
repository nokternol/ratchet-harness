import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { SliceDraftSchema } from "../compiler/index.ts";
import { PLANS_FOLDER } from "../core/index.ts";

const WordsSchema = z.strictObject({ title: z.string(), text: z.string() });

/** How far a plan has come, so that any session can carry on. */
const DraftSchema = z.strictObject({
	/** What the first review found, and who made it. Nobody, when no other company's model is listed. */
	review: z
		.strictObject({ by: z.string().optional(), findings: z.string() })
		.optional(),
	/** The plan as it was when the owner was first asked, or when its changes were last reviewed. */
	settled: z.string().optional(),
	/** The plan, and the titles of the questions still open, as the owner last had them in view. */
	shown: z
		.strictObject({ plan: z.string(), questions: z.array(z.string()) })
		.optional(),
	/** The owner has said something since the last review. */
	steered: z.boolean().default(false),
	/** The mark of each decision they agreed to. */
	agreed: z.array(z.string()).default([]),
	/** What was said about each decision. */
	talk: z
		.array(WordsSchema.extend({ from: z.enum(["owner", "agent"]) }))
		.default([]),
	/** How much of the talk the owner has had in view. */
	seen: z.number().default(0),
	/** The owner's words that nobody has answered yet. */
	owed: WordsSchema.optional(),
	/** The whole plan file, exactly as the owner approved it. */
	approved: z.string().optional(),
	/** The ticket that it came from: its words, and the part that was cut from them. */
	brought: z
		.strictObject({ words: z.string(), slice: SliceDraftSchema })
		.optional(),
});
export type Draft = z.infer<typeof DraftSchema>;

const fileOf = (repoRoot: string, name: string): string =>
	join(repoRoot, PLANS_FOLDER, `.draft-${name}.json`);

export const readDraft = (repoRoot: string, name: string): Draft => {
	const file = fileOf(repoRoot, name);
	return DraftSchema.parse(
		existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {},
	);
};

/** Written beside, then moved, so that a stopped command leaves the last whole one. */
export const saveDraft = (
	repoRoot: string,
	name: string,
	draft: Draft,
): void => {
	const file = fileOf(repoRoot, name);
	mkdirSync(join(repoRoot, PLANS_FOLDER), { recursive: true });
	writeFileSync(`${file}.new`, JSON.stringify(draft, null, 2));
	renameSync(`${file}.new`, file);
};

export const endDraft = (repoRoot: string, name: string): void =>
	rmSync(fileOf(repoRoot, name), { force: true });
