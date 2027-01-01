import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join, posix } from "node:path";
import { z } from "zod";
import {
	type CompiledSlice,
	type FailurePacket,
	type LlmClient,
	matchesPath,
	objectIn,
	readReply,
} from "../core/index.ts";
import { anyTestText } from "./any-test-text.ts";
import { writtenByOneOf } from "./test-writer.ts";
import type { TestTry, WriteTestsRequest } from "./test-writer-types.ts";

const GapsSchema = z.object({
	tests: z.array(
		z.object({
			name: z.string().min(1),
			from: z.string().min(1),
			given: z.string(),
			expectation: z.string(),
		}),
	),
});

type Gap = z.infer<typeof GapsSchema>["tests"][number];

const JUDGE_PROMPT = `Tests judge some code. Each mutant below is a small change to that code which no test noticed, so the tests let faults through. The code itself may be wrong.
Give a test for everything that the agreed words promise, a caller could see, and the tests would not notice going wrong. The mutants show where to look first, but code that is missing leaves no mutant. Leave out what the agreed words do not settle.
A test states what the agreed words ask for, never merely what the code does.
Reply with a JSON object of the form {"tests": [{"name": "...", "from": "the agreed words it comes from, copied exactly", "given": "what is set up and called", "expectation": "one assertion, as code, in the way the tests shown make theirs"}]}.`;

const SettledSchema = z.object({ settled: z.array(z.number().int()) });

const REFEREE_PROMPT = `You are given the agreed words of some work, and tests proposed for it. You are not shown the code, which may be wrong.
A test is settled when the agreed words alone make its expected result the only right one. Give the numbers of the settled tests.
Reply with a JSON object of the form {"settled": [1, 2]}.`;

/** Fewer words than this could be found in any plan. */
const LEAST_WORDS_QUOTED = 3;

const flat = (text: string): string => text.replace(/\s+/g, " ").trim();

/** tests/a.spec.ts gives tests/a.gaps.spec.ts, then tests/a.gaps-2.spec.ts. */
const freePath = (repoRoot: string, test: string): string => {
	const { dir, base } = posix.parse(test);
	const [name = "", ...rest] = base.split(".");
	for (let count = 1; ; count += 1) {
		const mark = count === 1 ? "gaps" : `gaps-${count}`;
		const path = posix.join(dir, [name, mark, ...rest].join("."));
		if (!existsSync(join(repoRoot, path))) return path;
	}
};

const answerOf = async <T>(
	judge: LlmClient,
	system: string,
	parts: readonly string[],
	schema: z.ZodType<T>,
): Promise<T | undefined> => {
	const user = parts.join("\n\n");
	const reply = await judge.complete({ system, user, jsonMode: true });
	const reading = readReply(objectIn(reply), schema);
	return reading.ok ? reading.value : undefined;
};

const plain = (text: string): string =>
	` ${flat(text).replace(/[.,;:]+(?= |$)/g, "")} `;

const quotes = (words: readonly string[], from: string): boolean =>
	flat(from).split(" ").length >= LEAST_WORDS_QUOTED &&
	/** With a space at each end, so that "limit is 1" is no quote of "limit is 10". */
	words.some((one) => plain(one).includes(plain(from)));

const numbered = (text: string): string =>
	text
		.split("\n")
		.map((line, index) => `${index + 1} ${line}`)
		.join("\n");

const entryOf = ({ given, expectation }: Gap): string =>
	`- Set up: ${given}\n- Then: ${expectation}`;

/** Tests for what the agreed words settle and the tests let through. Whoever says that the words settle it has not seen the code, so a fault in the code cannot sway them. */
const settledGaps = async (
	judge: LlmClient,
	words: readonly string[],
	shown: readonly string[],
	isOneAssertion: (code: string) => boolean,
): Promise<Gap[]> => {
	const agreed = ["## Agreed words", ...words];
	const found = await answerOf(
		judge,
		JUDGE_PROMPT,
		[...agreed, ...shown],
		GapsSchema,
	);
	const quoted = (found?.tests ?? []).filter(
		({ from, expectation }) =>
			quotes(words, from) && isOneAssertion(expectation),
	);
	if (quoted.length === 0) return [];
	const proposed = quoted.map(
		(gap, index) => `### ${index + 1}. ${gap.name}\n${entryOf(gap)}`,
	);
	const answer = await answerOf(
		judge,
		REFEREE_PROMPT,
		[...agreed, "## Proposed tests", ...proposed],
		SettledSchema,
	);
	return quoted.filter((_, index) => answer?.settled.includes(index + 1));
};

/** Has a judge find what the tests of a slice let through, and a writer add tests for it. Gives the new file. A test in it may fail, which shows a fault in the code. */
export const closeGaps =
	({
		judge,
		models,
		mayWrite = () => true,
		onTry,
		...tools
	}: Pick<
		WriteTestsRequest,
		"repoRoot" | "repoFiles" | "check" | "runTests" | "testText" | "advice"
	> & {
		readonly judge: LlmClient;
		/** Those that may write the tests, cheapest first. */
		readonly models: readonly LlmClient[];
		readonly mayWrite?: (path: string) => boolean;
		readonly onTry?: (slice: CompiledSlice, record: TestTry) => void;
	}) =>
	async (
		slice: CompiledSlice,
		survivors: FailurePacket,
		/** Every test file that judges the slice so far. */
		tests: readonly string[],
	): Promise<string | undefined> => {
		const { alm, harness } = slice;
		const [first] = tests;
		if (!first) return undefined;
		const file = freePath(tools.repoRoot, first);
		if (!mayWrite(file)) return undefined;
		if (harness.allowed_write_globs.some((glob) => matchesPath(file, glob)))
			return undefined;

		const code = [...new Set(survivors.items.map((item) => item.file))];
		const known = new Set(await tools.repoFiles());
		const root = realpathSync(tools.repoRoot);
		/** A link could lead to a file that git ignores. */
		const mayShow = (path: string) =>
			known.has(path) && realpathSync(join(root, path)) === join(root, path);
		if (![...code, ...tests].every(mayShow)) return undefined;
		const read = (path: string) =>
			readFileSync(join(tools.repoRoot, path), "utf8");

		const gaps = await settledGaps(
			judge,
			[alm.plain_english_deliverable, ...alm.acceptance_criteria],
			[
				"## Code",
				...code.map((path) => `### ${path}\n${numbered(read(path))}`),
				"## Tests",
				...tests.map((path) => `### ${path}\n${read(path)}`),
				"## Mutants",
				...survivors.items.map(
					(item) => `${item.file}:${item.line} ${item.code}: ${item.message}`,
				),
			],
			(tools.testText ?? anyTestText).isOneAssertion,
		);
		if (gaps.length === 0) return undefined;
		const written = await writtenByOneOf(models, {
			...tools,
			file,
			onTry: (record) => onTry?.(slice, record),
			list: {
				contracts: new Map(),
				language: `Repeat the helpers that you need from ${first}:\n${read(first)}`,
				files: new Map([
					[
						file,
						{
							judges: [],
							tests: gaps.map((gap) => ({
								name: gap.name,
								entry: entryOf(gap),
								assertion: gap.expectation,
								passesAlready: true,
							})),
						},
					],
				]),
			},
		});
		return written.ok ? file : undefined;
	};
