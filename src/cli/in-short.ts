import { existsSync } from "node:fs";
import { join } from "node:path";
import { isInsideRepo, type ListedTest } from "../core/index.ts";
import type { Short } from "../hitl/index.ts";
import {
	changesBetween,
	type Draft,
	leftOutOf,
	type PlanChanges,
	type PlanDecision,
	type Source,
	sourceOf,
} from "../planning/index.ts";
import { type TestList, testListIn } from "../test-writer/index.ts";

export interface InShort {
	readonly repoRoot: string;
	readonly ask: string;
	readonly plan: string;
	readonly tests: TestList;
	readonly draft: Draft;
	readonly decisions: readonly PlanDecision[];
}

const testsOf = ({ files }: TestList): ListedTest[] =>
	[...files.values()].flatMap(({ tests }) => tests);

/** The questions that the owner has not agreed to yet. */
export const openQuestions = ({
	decisions,
	draft,
}: Pick<InShort, "decisions" | "draft">): PlanDecision[] =>
	decisions.filter(({ mark }) => !draft.agreed.includes(mark));

const sourceIn =
	({ repoRoot, ask, draft }: InShort) =>
	(test: ListedTest): Source =>
		sourceOf(
			test,
			[ask, ...draft.talk.filter(({ from }) => from === "owner").map(textOf)]
				/** So that no quote can run from one thing they said into the next. */
				.join(" | "),
			(path) => isInsideRepo(path) && existsSync(join(repoRoot, path)),
		);
const textOf = ({ text }: { readonly text: string }): string => text;

/** What an edit did to the plan since `before`. */
export const changesSince = (now: InShort, before: string): PlanChanges => {
	const listed = testListIn(before);
	return changesBetween(
		{ plan: before, tests: listed.ok ? testsOf(listed.value) : [] },
		{ plan: now.plan, tests: testsOf(now.tests) },
		sourceIn(now),
	);
};

/** What is different from when the owner last looked, or nothing. */
export const newToOwner = (now: InShort): Short["changes"] => {
	const { shown } = now.draft;
	if (!shown) return undefined;
	const open = openQuestions(now).map(({ title }) => title);
	const all = now.decisions.map(({ title }) => title);
	const changes = {
		...changesSince(now, shown.plan),
		asked: open.filter((title) => !shown.questions.includes(title)),
		notAsked: shown.questions.filter((title) => !all.includes(title)),
	};
	const isSame = Object.values(changes).every(
		(one) => one === 0 || (Array.isArray(one) && one.length === 0),
	);
	return isSame ? undefined : changes;
};

/** Whether the changes are more than lines that no headline stands for. */
export const needsALook = (changes: Short["changes"]): boolean =>
	changes !== undefined &&
	Object.values(changes).some((one) => Array.isArray(one) && one.length > 0);

/** The whole plan in headlines, with what needs the owner apart from the rest. */
export const inShort = (now: InShort, asking: string): Short => {
	const sourceFor = sourceIn(now);
	const all = testsOf(now.tests).map((test) => ({
		name: test.name,
		source: sourceFor(test),
	}));
	return {
		questions: openQuestions(now)
			.map(({ title }) => title)
			.filter((title) => title !== asking),
		guesses: all
			.filter(({ source }) => source === "guess")
			.map(({ name }) => name),
		settled: all.filter(({ source }) => source !== "guess"),
		leftOut: leftOutOf(now.plan),
	};
};
