import { z } from "zod";
import {
	type Advice,
	AdviceSchema,
	ask,
	type CompiledSlice,
	type LlmClient,
	SETTINGS_FILE,
} from "../core/index.ts";
import { type Call, callInFull } from "../diagnostics/index.ts";
import type { TryRecord } from "../execution/index.ts";
import { formatMinimalFixTask } from "../gates/index.ts";
import { StepKind } from "../ratchet/index.ts";
import { faultsByRule, signsOfTheLimit } from "./faults-by-rule.ts";
import { LOOK_BACK_PROMPT } from "./look-back-prompt.ts";

/** The most characters of one message or reply that are looked at. Its start and end are kept. */
const MOST_CHARACTERS = 30_000;

const FindingSchema = z.object({
	cause: z.enum(["harness", "plan", "model", "unknown"]),
	finding: z.string().min(1),
	evidence: z.string().min(1),
	mend: z.string(),
	advice: AdviceSchema.nullish().catch(null),
});
export type Finding = z.infer<typeof FindingSchema>;

/** Whether a slice did not go as meant: a model had to hand it on, or it stopped. */
export const needsLookBack = (tries: readonly TryRecord[]): boolean =>
	tries.some(
		({ next }) =>
			next?.kind === StepKind.escalate || next?.kind === StepKind.abort,
	);

/** What a replay of a slice showed. */
export interface Replayed {
	readonly said: string;
	readonly calls: readonly Call[];
}

/** What a slice's trace showed. */
export interface LookedBack {
	readonly text: string;
	readonly cause: Finding["cause"];
}

/** What was seen of a slice's work besides the tries at its code. */
export interface Seen {
	/** The text of its own files before it was built. Null is a file that was not there. */
	readonly start?: Readonly<Record<string, string | null>> | undefined;
	/** Every call made for it, in order. */
	readonly calls: readonly Call[];
	/** What each refused try at its tests was refused for, and why it stopped. */
	readonly notes: readonly string[];
	/** Does the slice again in a copy, and tells what happens. */
	readonly replay?: (() => Promise<Replayed>) | undefined;
}

const shorten = (text: string): string => {
	if (text.length <= MOST_CHARACTERS) return text;
	const half = MOST_CHARACTERS / 2;
	return `${text.slice(0, half)}\n[left out: ${text.length - MOST_CHARACTERS} characters]\n${text.slice(-half)}`;
};

const resultInWords = ({ result }: TryRecord): string => {
	if ("error" in result) return result.error;
	if ("unusable" in result)
		return `The reply could not be used: ${result.unusable}`;
	return result.passed
		? "It passed."
		: formatMinimalFixTask(result.packet, () => undefined);
};

/** As JSON, so that nothing within a message or a reply can pass for the log's own words. */
const describeTry = (record: TryRecord, index: number): string =>
	JSON.stringify({
		try: index + 1,
		model: record.tier + 1,
		sent: shorten(record.sent),
		replies: record.replies.map(shorten),
		result: resultInWords(record),
		next: record.next ?? "Nothing: the work was done.",
	});

/** Each model's tries that did not end in a pass, as each model has its own limits. */
const troubledModels = (tries: readonly TryRecord[]): TryRecord[][] =>
	[...new Set(tries.map(({ tier }) => tier))]
		.map((tier) => tries.filter((record) => record.tier === tier))
		.filter(needsLookBack);

const askWhy = async (
	slice: CompiledSlice,
	tries: readonly TryRecord[],
	model: LlmClient,
	{ start, calls, notes }: Seen,
	/** What a replay showed, once there has been one. */
	replayed?: Replayed,
): Promise<Finding> => {
	const reading = await ask(
		model,
		{
			system: LOOK_BACK_PROMPT,
			user: [
				`The work: ${slice.alm.plain_english_deliverable}`,
				...tries.map(describeTry),
				...troubledModels(tries)
					.flatMap(signsOfTheLimit)
					.map((sign) => `A sign seen by the harness: ${sign}`),
				...(start
					? [`Its files before any try: ${shorten(JSON.stringify(start))}`]
					: []),
				...notes.map((note) => `Seen by the harness: ${note}`),
				...calls.map((call) => `A call: ${callInFull(call)}`),
				...(replayed
					? [
							`The same work was then done again in a copy: ${JSON.stringify(shorten(replayed.said))}`,
							...replayed.calls.map(
								(call) => `A call made in the copy: ${callInFull(call)}`,
							),
						]
					: []),
			].join("\n\n"),
		},
		FindingSchema,
		{ isVerdict: true },
	);
	if (!reading.ok) throw new Error(reading.problem);
	return reading.value;
};

/** What needs no judge: the harness's own fault, or a model or check that did not work. */
const plainCause = (
	slice: CompiledSlice,
	tries: readonly TryRecord[],
): string[] => {
	const { result } = tries.at(-1) ?? {};
	const broken =
		result && "error" in result
			? [
					result.from === "model"
						? `A model gave no answer, or its code did not end: ${result.error}`
						: `A check broke: ${result.error}`,
				]
			: [];
	return [...broken, ...faultsByRule(slice, tries)];
};

const WHO = {
	harness: "the harness is at fault",
	plan: "the plan or its tests are at fault",
	model: "the model had all it needed",
	unknown: "the cause is not known",
} as const;

/** Advice is never added by itself: it is the user's to accept. */
const proposal = (advice: Advice, name: string): string =>
	`- Advice that may help next time: ${JSON.stringify(advice)}\n  Show the owner. If they agree, add it to "advice" on ${name} in the model list or, if any model would need it, in ${SETTINGS_FILE}.`;

/** Asks for the cause. When the record does not show it, the work is replayed, and the question is put once more. */
const judge = async (
	slice: CompiledSlice,
	tries: readonly TryRecord[],
	model: LlmClient,
	seen: Seen,
): Promise<Finding> => {
	const first = await askWhy(slice, tries, model, seen);
	if (first.cause !== "unknown" || !seen.replay) return first;
	return askWhy(slice, tries, model, seen, await seen.replay());
};

/** Finds why a slice did not go as meant. A model is asked only when the cause is not plain. */
export const lookBack = async (
	slice: CompiledSlice,
	tries: readonly TryRecord[],
	model: LlmClient,
	/** The user's name for the model that made a try. */
	nameOf: (tier: number) => string = (tier) => `model ${tier + 1}`,
	seen: Seen = { calls: [], notes: [] },
): Promise<LookedBack> => {
	const causes = troubledModels(tries).map((own) => plainCause(slice, own));
	const plain = causes.flat().map((cause) => `- ${cause}`);
	const isPlain = causes.length > 0 && causes.every((one) => one.length > 0);
	if (isPlain) {
		const isOurs = troubledModels(tries).some(
			(own) => faultsByRule(slice, own).length > 0,
		);
		const text = [`${slice.id}: the cause is plain`, ...plain].join("\n");
		return { text, cause: isOurs ? "harness" : "model" };
	}
	try {
		const { cause, finding, evidence, mend, advice } = await judge(
			slice,
			tries,
			model,
			seen,
		);
		const text = [
			`${slice.id}: ${WHO[cause]}`,
			`- ${finding}`,
			`- Shown by: ${evidence}`,
			`- To mend it: ${mend}`,
			...(advice
				? [proposal(advice, nameOf(troubledModels(tries)[0]?.[0]?.tier ?? 0))]
				: []),
			...plain,
		].join("\n");
		return { text, cause };
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		const text = [
			`${slice.id}: could not be looked back on: ${reason}`,
			...plain,
		].join("\n");
		return { text, cause: "unknown" };
	}
};
