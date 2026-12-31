import { z } from "zod";
import {
	PlanIdSchema,
	type SliceDraft,
	SliceDraftSchema,
} from "../compiler/index.ts";
import { type CompiledSlice, matchesPath } from "../core/index.ts";
import type { TestList } from "../test-writer/index.ts";
import { fenced, lowered, withoutSections } from "./outline.ts";

/** What a ticket carries so that the harness can build it, in any copy of the project. */
export const TicketSchema = z.strictObject({
	/** The form of this file. */
	ratchet_ticket: z.literal(1),
	plan: PlanIdSchema,
	part: PlanIdSchema,
	/** The parts that must be built first, and the files that show they were. */
	needs: z.array(
		z.strictObject({
			part: PlanIdSchema,
			title: z.string(),
			files: z.array(z.string()),
		}),
	),
	/** The commit that was checked out when the ticket was made. */
	made_at: z
		.string()
		.regex(/^[a-f0-9]{7,64}$/)
		.optional(),
	/** A whole plan file for this part. */
	words: z.string(),
	slice: SliceDraftSchema,
});
export type Ticket = z.infer<typeof TicketSchema>;

const FENCED = /^[ \t>]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)^[ \t>]*\1[ \t]*$/gm;

const asJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

/** Reads a ticket's file, or the one block of code that holds it in a page copied from a tracker. */
export const readTicket = (
	text: string,
):
	| { readonly ok: true; readonly ticket: Ticket }
	| { readonly ok: false; readonly problem: string } => {
	const whole = asJson(text);
	const held =
		whole === undefined
			? [...text.matchAll(FENCED)].flatMap(([, , inside = ""]) =>
					inside.includes('"ratchet_ticket"') ? [asJson(inside)] : [],
				)
			: [whole];
	const [only, ...others] = held.filter((one) => one !== undefined);
	if (held.length === 0)
		return { ok: false, problem: "It holds no part made by ratchet tickets" };
	if (others.length > 0)
		return {
			ok: false,
			problem: "It holds more than one part. Save the one you want by itself",
		};
	const read = TicketSchema.safeParse(only);
	return read.success
		? { ok: true, ticket: read.data }
		: {
				ok: false,
				problem: `This part is damaged: ${z.prettifyError(read.error)}`,
			};
};

/** A part as its author wrote it, without the grade, which is worked out afresh. What it needed is in the ticket. */
const draftFrom = ({
	complexity,
	harness,
	...rest
}: CompiledSlice): SliceDraft => {
	const { max_ratchet_iterations, mutation_threshold, ...held } = harness;
	return SliceDraftSchema.parse({ ...rest, depends_on: [], harness: held });
};

export interface ApprovedPlan {
	readonly name: string;
	readonly ask: string;
	readonly plan: string;
	readonly decisions: string;
	readonly tests: TestList;
	/** In the order they are built. */
	readonly slices: readonly CompiledSlice[];
	readonly commit?: string;
}

/** Every part that must be there before this one, the first to build first. */
const neededBy = (
	{ depends_on }: CompiledSlice,
	slices: readonly CompiledSlice[],
): readonly CompiledSlice[] => {
	const wanted = new Set<string>();
	const want = (ids: readonly string[]): void => {
		for (const id of ids) {
			if (wanted.has(id)) continue;
			wanted.add(id);
			want(slices.find((one) => one.id === id)?.depends_on ?? []);
		}
	};
	want(depends_on);
	return slices.filter(({ id }) => wanted.has(id));
};

const section = (title: string, text: string): string[] =>
	text.trim() ? [`## ${title}`, "", text.trim(), ""] : [];

const isAgreement = (decisions: string): boolean =>
	!/^\W*none\W*$/i.test(decisions);

/** The parts of the plan that are for this slice, and those of the parts it needs. */
const sharesOf = (
	slice: CompiledSlice,
	{ tests, slices }: ApprovedPlan,
): { readonly own: string; readonly given: string } => {
	const files = [...tests.files].filter(([file]) =>
		slice.harness.readonly_oracle_paths.includes(file),
	);
	const judged = new Set(files.flatMap(([, { judges }]) => judges));
	/** Files it writes that none of its own tests judge. */
	const unjudged = new Set(
		[...tests.contracts.keys()].filter(
			(path) =>
				!judged.has(path) &&
				slice.harness.allowed_write_globs.some((glob) =>
					matchesPath(path, glob),
				),
		),
	);
	const earlier = new Set(
		neededBy(slice, slices).flatMap(({ harness }) =>
			[...tests.files]
				.filter(([file]) => harness.readonly_oracle_paths.includes(file))
				.flatMap(([, { judges }]) => judges),
		),
	);
	const contracts = (paths: ReadonlySet<string>, level: string): string =>
		[...tests.contracts]
			.filter(([path]) => paths.has(path))
			.map(([path, code]) => `${level} ${path}\n${fenced(code)}`)
			.join("\n\n");
	const listed = files.map(([file, { judges, tests: each }]) =>
		[
			`### ${file}`,
			`Judges: ${judges.join(", ")}`,
			...each.map(({ name, entry }) => `\n#### ${name}\n${entry}`),
		].join("\n"),
	);
	const existing = slice.harness.readonly_oracle_paths.join(", ");
	return {
		own: [
			...section("Contract", contracts(judged, "###")),
			...section(
				"It must also keep to, though no test of its own shows it",
				contracts(unjudged, "###"),
			),
			...section("Test language", files.length > 0 ? tests.language : ""),
			...section(
				"Tests",
				listed.join("\n\n") ||
					`None to write. ${existing || "The project's own checks"} will judge it.`,
			),
		].join("\n"),
		given: contracts(
			new Set(
				[...earlier].filter((path) => !judged.has(path) && !unjudged.has(path)),
			),
			"###",
		),
	};
};

/** Makes the ticket for one part: all that is needed to build it with nothing else to hand. */
export const ticketFor = (
	slice: CompiledSlice,
	approved: ApprovedPlan,
): Ticket => {
	const { name, ask, plan, decisions, slices, commit } = approved;
	const { alm, harness } = slice;
	const { own, given } = sharesOf(slice, approved);
	const background = withoutSections(plan, [
		"contract",
		"test language",
		"tests",
	]);
	const words = [
		"# Ask",
		"",
		ask,
		"",
		"# Plan",
		"",
		`This is one part of the plan "${name}". Build only this part.`,
		"",
		...section(
			"This part",
			[
				`${alm.title}. ${alm.plain_english_deliverable}`,
				alm.acceptance_criteria.map((one) => `- ${one}`).join("\n"),
				`It may change: ${harness.allowed_write_globs.join(", ")}`,
			].join("\n\n"),
		),
		...section(
			"Agreed already",
			isAgreement(decisions) ? lowered(decisions, 1) : "",
		),
		...section("There before this part starts", given),
		own,
		...section(
			"Background: the whole plan, most of which is for other parts",
			lowered(background, 2),
		),
		"# Decisions",
		"",
		"None",
		"",
	].join("\n");
	return TicketSchema.parse({
		ratchet_ticket: 1,
		plan: name,
		part: slice.id,
		needs: neededBy(slice, slices).map((one) => ({
			part: one.id,
			title: one.alm.title,
			files: one.harness.allowed_write_globs.filter(
				(path) => !/[*?[{]/.test(path),
			),
		})),
		...(commit && { made_at: commit }),
		words,
		slice: draftFrom(slice),
	});
};

/** The page that people read: what they get, then what whoever builds it needs. */
export const ticketPage = (
	{ needs, part }: Ticket,
	slice: CompiledSlice,
	approved: ApprovedPlan,
	file: string,
): string => {
	const { alm } = slice;
	const { own, given } = sharesOf(slice, approved);
	const list = (items: readonly string[]) =>
		items.map((one) => `- ${one}`).join("\n");
	return [
		`# ${alm.title}`,
		"",
		alm.plain_english_deliverable,
		"",
		...section("Done when", list(alm.acceptance_criteria)),
		...section(
			"Build these first",
			list(needs.map(({ title, part: id }) => `${title} (${id})`)) ||
				"Nothing. This can start now.",
		),
		...section("What was asked for", approved.ask),
		...section(
			"What the owner agreed",
			isAgreement(approved.decisions) ? lowered(approved.decisions, 1) : "",
		),
		...section(
			"For whoever builds it",
			[
				`By hand: change only ${slice.harness.allowed_write_globs.join(", ")}, and make the tests below pass.`,
				`With ratchet: save the file ${file} that comes with this ticket, then tell your agent "Pick up ${part} with ratchet pickup <that file>".`,
			].join("\n\n"),
		),
		...section("There before this part starts", given),
		own,
	].join("\n");
};
