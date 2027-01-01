import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compileSlices, PlanIdSchema, readWords } from "../compiler/index.ts";
import { isOffLimits } from "../core/index.ts";
import { SliceSandbox } from "../execution/index.ts";
import { toolRunner } from "../gates/index.ts";
import { findLines, repoFiles } from "../git/index.ts";
import { readPlace, type Short, tellWindow } from "../hitl/index.ts";
import { userModels } from "../models/index.ts";
import {
	DECISION_GUIDANCE,
	DECISIONS_FORM,
	type Draft,
	inLines,
	isSound,
	PLAN_GUIDANCE,
	type PlanDecision,
	REPLY_GUIDANCE,
	REVIEW_PROMPT,
	readDecisions,
	readDraft,
	readPlanFile,
	reviewPlan,
	saveDraft,
} from "../planning/index.ts";
import {
	contractProblems,
	type TestList,
	testListIn,
} from "../test-writer/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { cutApproved } from "./cut-approved.ts";
import { type OwnerSays, putToOwner } from "./discuss.ts";
import { ensureWindow } from "./hold-window.ts";
import {
	changesSince,
	inShort,
	needsALook,
	newToOwner,
	openQuestions,
} from "./in-short.ts";
import { ownGuidance } from "./own-guidance.ts";
import { isAmended, isCut, planFile, planName } from "./plan-place.ts";
import { reviewersFor } from "./reviewer.ts";
import { windowSocket } from "./window.ts";

/** What the owner is asked last, about the plan as a whole. */
const BUILD = "Build this plan?";
/** What the owner is shown when an answer of theirs has changed the plan. */
const CHANGED = "Here is what changes";
const NO_TESTS_NEEDED = /^#{1,2}\s+tests\s+none\b/im;

interface Step {
	readonly name: string;
	readonly place: Place;
	readonly say: (line: string) => void;
	/** The whole plan file, as it was when this command began. */
	readonly words: string;
	readonly ask: string;
	readonly plan: string;
	readonly tests: TestList;
	/** None until someone has looked for them. */
	readonly decisions: readonly PlanDecision[];
	draft: Draft;
}

const inShortOf = (step: Step) => ({
	...step,
	repoRoot: step.place.repoRoot,
});

const done = (text: string): Ending => ({ exitCode: 0, text });
const refused = (text: string): Ending => ({ exitCode: 2, text });

/** Changes what is on disk now, because the owner may have answered in the chat while this command waited. */
const keep = (
	step: Step,
	change: Partial<Draft> | ((draft: Draft) => Partial<Draft>),
): void => {
	const { repoRoot } = step.place;
	const saved = readDraft(repoRoot, step.name);
	const now = saved.review ? saved : step.draft;
	const changes = typeof change === "function" ? change(now) : change;
	step.draft = { ...now, ...changes };
	saveDraft(repoRoot, step.name, step.draft);
};

/** The draft as it is on disk now. */
const refresh = (step: Step): Draft => {
	keep(step, {});
	return step.draft;
};

/** The text that a Show line leads to: the lines themselves, so that agreement holds when they only move. */
const textAt =
	(repoRoot: string, file: string, words: string) =>
	(show: string): string => {
		try {
			const { path, content, highlight } = readPlace(repoRoot, show);
			if (!highlight) return show;
			return (path === file ? words : content)
				.split("\n")
				.slice(highlight.fromLine - 1, highlight.toLine)
				.join("\n");
		} catch {
			return show;
		}
	};

/** How far the plan has come. One that was cut, and mended since, starts from what was approved. */
const draftOf = (repoRoot: string, name: string): Draft => {
	const draft = readDraft(repoRoot, name);
	if (draft.review || !isCut(repoRoot, name)) return draft;
	const words = readWords(repoRoot, name);
	const before = readPlanFile(words);
	if (!before.ok) return draft;
	const listed = readDecisions(
		before.decisions ?? "None",
		textAt(repoRoot, planFile(name), words),
	);
	return {
		...draft,
		review: { findings: "" },
		settled: before.plan,
		shown: { plan: before.plan, questions: [] },
		steered: true,
		agreed: listed.ok ? listed.decisions.map(({ mark }) => mark) : [],
	};
};

/** Reads the plan file, or says all that keeps it from being built. */
const readStep = (
	name: string,
	place: Place,
	say: Step["say"],
):
	| { readonly ok: true; readonly step: Step; readonly decisions?: string }
	| { readonly ok: false; readonly ending: Ending } => {
	const file = planFile(name);
	const path = join(place.repoRoot, file);
	const mend = (problems: string): Ending =>
		refused(`${file}: ${problems}\nMend it, then run: ratchet next ${name}`);
	if (!existsSync(path))
		return {
			ok: false,
			ending: refused(
				`There is no ${file}. Run: ratchet start ${name} "<the owner's own words>"`,
			),
		};
	const words = readFileSync(path, "utf8");
	const reading = readPlanFile(words);
	if (!reading.ok) return { ok: false, ending: mend(reading.problem) };
	const tests = testListIn(reading.plan);
	if (!tests.ok) return { ok: false, ending: mend(tests.problems.join("\n")) };
	if (tests.value.files.size === 0 && !NO_TESTS_NEEDED.test(reading.plan))
		return {
			ok: false,
			ending: mend(`It lists no tests.\n\n${PLAN_GUIDANCE}\n`),
		};
	const unjudged = contractProblems(tests.value, (one) =>
		existsSync(join(place.repoRoot, one)),
	);
	if (unjudged.length > 0)
		return { ok: false, ending: mend(unjudged.join("\n")) };
	/** A plan that was cut once has had its test files written. */
	const taken = isCut(place.repoRoot, name)
		? []
		: [...tests.value.files.keys()].filter((one) =>
				existsSync(join(place.repoRoot, one)),
			);
	if (taken.length > 0)
		return {
			ok: false,
			ending: mend(
				`${taken.join(", ")} is there already. The harness writes whole test files and never changes one that exists. List the new tests in a new file beside it`,
			),
		};
	const { ask, plan, decisions } = reading;
	const draft = draftOf(place.repoRoot, name);
	const step = { name, place, say, words, ask, plan, draft, decisions: [] };
	return {
		ok: true,
		step: { ...step, tests: tests.value },
		...(decisions !== undefined && { decisions }),
	};
};

/** Tells the owner what is going on while nothing waits for them, if the window is open. */
const progress = async (place: Place, text: string): Promise<void> => {
	await tellWindow(windowSocket(place), ["progress", text]);
};

/** Has another model look at the plan, or the next one when that gives no answer. Gives nothing when the user lists none that may. */
const review = async (
	{ ask, plan, place, say }: Step,
	change?: {
		readonly before: string;
		readonly said: string;
		readonly did: string;
	},
): Promise<{ readonly by: string; readonly findings: string } | undefined> => {
	const { repoRoot, modelList, env, timeoutMs } = place;
	const models = userModels({ listPath: modelList, env, timeoutMs });
	const reviewers = reviewersFor(models, env);
	if (reviewers.length === 0) return undefined;
	const sandbox = new SliceSandbox({
		repoRoot,
		writable: [],
		oracles: [],
		oneWayDoors: [],
	});
	const runTool = toolRunner(timeoutMs);
	const reviewing = {
		ask,
		plan,
		repoFiles: (await repoFiles(runTool, repoRoot)).filter(
			(path) => !isOffLimits(path),
		),
		find: (words: string) => findLines(runTool, repoRoot, words),
		read: (path: string) => {
			const file = sandbox.read(path);
			return file.ok ? file.text : undefined;
		},
		...(change && { change }),
		also: ownGuidance(repoRoot, "review"),
	};
	const problems: string[] = [];
	for (const { model, by } of reviewers) {
		say(`${by} reviews the ${change ? "changes" : "plan"}`);
		if (change)
			await progress(place, `${by} is checking what your agent changed.`);
		try {
			const findings = await reviewPlan({ ...reviewing, model: model.client });
			return { by, findings };
		} catch (error) {
			const why = error instanceof Error ? error.message : String(error);
			say(`${model.name} gave no review: ${why}`);
			problems.push(why);
		}
	}
	throw new Error(`No model could review the plan:\n${problems.join("\n")}`);
};

const afterReview = ({ name, draft, place }: Step): Ending => {
	const { by, findings = "" } = draft.review ?? {};
	return done(
		[
			by
				? `${by} reviewed the plan:\n\n${findings}\n\nCheck each finding against the code before you act on it. Where it holds, mend the plan with the smallest change.`
				: `No model that may start T3 is listed, so nobody else has reviewed this plan. Tell the owner that. Attack it yourself, and mend what you find:\n\n${REVIEW_PROMPT}`,
			`Then find what only the owner can settle.\n\n${DECISION_GUIDANCE}${ownGuidance(place.repoRoot, "decide")}`,
			DECISIONS_FORM,
			`Then run, in the background: ratchet next ${name}\nA window opens for the owner. The command ends when they have said something. They may answer you in this chat instead. Then run: ratchet heard ${name} "<their exact words>"`,
		].join("\n\n"),
	);
};

const answerThem = ({ name, draft, place }: Step): Ending => {
	const { title = "", text = "" } = draft.owed ?? {};
	return done(
		`The owner says about "${title}":\n\n${text}\n\n${REPLY_GUIDANCE}${ownGuidance(place.repoRoot, "reply")}\n\nThen run, in the background: ratchet next ${name} "<your answer to them>"`,
	);
};

/** Notes what the owner said. Words that nobody has answered yet are kept with it. */
const heard = (step: Step, title: string, text: string): Ending => {
	keep(step, ({ talk, owed }) => ({
		steered: true,
		owed: {
			title,
			text: owed ? `About "${owed.title}": ${owed.text}\n\n${text}` : text,
		},
		talk: [...talk, { title, from: "owner", text }],
	}));
	return answerThem(step);
};

/** Closes the window, once there is nothing more for the owner to do in it. */
const shutWindow = async (place: Place): Promise<void> => {
	await tellWindow(windowSocket(place), ["shut"]);
};

const windowGone = ({ name }: Step): Ending => ({
	exitCode: 1,
	text: `The window was closed, or another command took its place. Nothing more was agreed. If you have just run ratchet heard ${name}, do what that printed. If not, tell the owner, and when they are ready run: ratchet next ${name}`,
});

/** Looks, once for each time the owner speaks, for what the edit after it broke, added or lost. Gives nothing when all is well. */
const reviewChanges = async (step: Step): Promise<Ending | undefined> => {
	const { plan, draft, name, place } = step;
	if (!draft.steered || draft.settled === undefined || draft.settled === plan)
		return undefined;
	const said = draft.talk.map(
		({ title, from, text }) => `${title}, ${from}: ${text}`,
	);
	const did = inLines(changesSince(inShortOf(step), draft.settled));
	const found = await review(step, {
		before: draft.settled,
		said: said.join("\n") || "Nothing. The plan was mended after it was cut.",
		did,
	});
	/** They spoke in the chat while the review ran, so it is out of date. */
	if (refresh(step).owed) return answerThem(step);
	keep(step, { settled: plan, steered: false });
	if (!found || isSound(found.findings)) return undefined;
	await progress(place, `${found.by} had points. Your agent is on them.`);
	const seen = inLines(
		changesSince(inShortOf(step), step.draft.shown?.plan ?? draft.settled),
	);
	return done(
		`This is what you changed since the owner last looked, worked out by code. They will see it:\n\n${seen}\n\n${found.by} checked it:\n\n${found.findings}\n\nCheck each against the code. Mend what holds, and take back whatever the owner's words did not call for. Put a new choice for the owner under Decisions.\nThen run, in the background: ratchet next ${name}\nIf it makes your last answer to them wrong, give a new one: ratchet next ${name} "<your answer to them>"`,
	);
};

/** What a part from a ticket will be held to. Someone may have changed the ticket, and only this shows it. */
const fromTicket = ({ draft, words }: Step): string[] => {
	const { brought } = draft;
	if (!brought) return [];
	const from = "It came from a ticket, which others may have changed.";
	if (brought.words !== words)
		return [`${from} Your agent has updated it for today's code.`];
	const cut = compileSlices([brought.slice]);
	const [part] = cut.ok ? cut.value.slices : [];
	if (!part) return [from];
	const { signals, harness } = part;
	return [
		from,
		`The ticket says it may change ${harness.allowed_write_globs.join(", ")}. ${
			signals.harm_past_checks
				? `It says the harm if the checks miss something is: ${signals.harm_past_checks}`
				: "It says little harm would come of a fault that the checks miss, so the cheapest models build it."
		}`,
	];
};

const lastWords = (step: Step, agreed: number): string => {
	const { plan, tests } = step;
	const files = [...tests.files.values()];
	const count = files.reduce((sum, file) => sum + file.tests.length, 0);
	const writes = new Set(files.flatMap(({ judges }) => judges));
	return [
		agreed > 0
			? "You have agreed every decision in it."
			: "Your agent found nothing in it that you need to decide. Reply if you think otherwise.",
		...fromTicket(step),
		count > 0
			? `Cheap models will write ${count} tests, then the code to pass them, in ${[...writes].join(", ")}.`
			: `The tests are there already. The whole plan is ${plan.split("\n").length} lines.`,
		"The plan is open above. If you agree, it is fixed as it stands and made ready to build.",
	].join("\n\n");
};

type Question = Pick<PlanDecision, "title" | "text" | "shows">;
type Ask = (
	question: Question,
	/** How many come after this one. */
	after: number,
) => Promise<OwnerSays>;

/** Gives what the agent must do now, or nothing once the owner has agreed. */
const unlessAgreed = async (
	step: Step,
	title: string,
	ask: () => Promise<OwnerSays>,
): Promise<Ending | undefined> => {
	if (refresh(step).owed) return answerThem(step);
	const inView = step.draft.talk.length;
	const questions = openQuestions(step).map((one) => one.title);
	const answer = await ask();
	if (answer.kind === "gone") return windowGone(step);
	/** They spoke in the chat before the question was up, so their click may not have meant all of it. */
	const { owed } = refresh(step);
	if (owed && answer.kind === "agreed") return answerThem(step);
	keep(step, { seen: inView, shown: { plan: step.plan, questions } });
	if (answer.kind === "agreed") return undefined;
	await progress(step.place, "Your agent has your reply.");
	return heard(step, title, answer.text);
};

/** Shows what their last answer did to the plan, before anything more is asked. With nothing more to ask, the last question shows it. */
const agreeChanges = async (
	step: Step,
	ask: Ask,
): Promise<Ending | undefined> => {
	const open = openQuestions(step).length;
	if (open === 0 || !needsALook(newToOwner(inShortOf(step)))) return undefined;
	const text =
		"Is this what you meant? Reply if it does too much, or too little.";
	return unlessAgreed(step, CHANGED, () =>
		ask({ title: CHANGED, text, shows: [] }, open + 1),
	);
};

const agreeEach = async (step: Step, ask: Ask): Promise<Ending | undefined> => {
	for (const decision of openQuestions(step)) {
		const { title, mark } = decision;
		const after = openQuestions(step).length;
		const other = await unlessAgreed(step, title, () => ask(decision, after));
		if (other) return other;
		keep(step, ({ agreed }) => ({ agreed: [...agreed, mark] }));
	}
	return undefined;
};

const agreeWhole = async (
	step: Step,
	ask: Ask,
): Promise<Ending | undefined> => {
	const file = planFile(step.name);
	const text = lastWords(step, step.decisions.length);
	const other = await unlessAgreed(step, BUILD, () =>
		ask({ title: BUILD, text, shows: [file] }, 0),
	);
	if (other) return other;
	const now = readFileSync(join(step.place.repoRoot, file), "utf8");
	if (now === step.words) return undefined;
	await progress(
		step.place,
		"The plan changed while you read it, so it is not approved. Your agent will ask again.",
	);
	return {
		exitCode: 1,
		text: `The plan changed while the owner was reading it, so it is not approved. Run: ratchet next ${step.name}`,
	};
};

/** Show lines that name no real place, found before the owner is called to the window. */
const faultsIn = (
	{ title, shows }: PlanDecision,
	{ repoRoot }: Place,
): string[] =>
	shows.flatMap((text) => {
		try {
			readPlace(repoRoot, text);
			return [];
		} catch (error) {
			const why = error instanceof Error ? error.message : String(error);
			return `"${title}" cannot show ${text}: ${why}. Mend its Show line`;
		}
	});

/** Walks the owner through what they have not yet agreed, then the plan as a whole. */
const discuss = async (
	step: Step,
	hold: () => Promise<void>,
): Promise<Ending> => {
	const { name, place, words, plan } = step;
	const socketPath = windowSocket(place);
	const unshown = openQuestions(step).flatMap((one) => faultsIn(one, place));
	if (unshown.length > 0)
		return refused(`${planFile(name)}: ${unshown.join("\n")}`);
	const version = createHash("sha256").update(words).digest("hex");
	const ask: Ask = async (question, after) => {
		await ensureWindow(socketPath, hold);
		const { talk, seen, shown } = step.draft;
		const now = inShortOf(step);
		const changes = newToOwner(now);
		const short: Short = {
			...inShort(now, question.title),
			...(changes && { changes }),
		};
		return putToOwner(socketPath, question, {
			...{ talk, seen, short, version, now: plan },
			before: changes && shown?.plan !== plan ? shown?.plan : undefined,
			/** Their answer is about the changes, so it goes beside them. */
			toAsk:
				question.title === CHANGED
					? []
					: [BUILD, ...openQuestions(step).map(({ title }) => title)],
			place: `1/${after + 1}`,
			plan: name,
		});
	};
	const other =
		(await reviewChanges(step)) ??
		(await agreeChanges(step, ask)) ??
		(await agreeEach(step, ask)) ??
		(await agreeWhole(step, ask));
	if (other) return other;
	keep(step, { approved: words });
	await shutWindow(place);
	return cutApproved(name, words, place, step.say);
};

/** Notes the agent's answer to the owner, in place of one they have not seen. Gives what to do instead when one is missing or not wanted. */
const answered = (
	step: Step,
	answer: string | undefined,
): Ending | undefined => {
	const { owed, talk, seen } = step.draft;
	if (owed && !answer) return answerThem(step);
	if (!answer) return undefined;
	const last = talk.at(-1);
	if (owed) {
		const said = { title: owed.title, from: "agent", text: answer } as const;
		keep(step, { owed: undefined, talk: [...talk, said] });
	} else if (last?.from === "agent" && talk.length > seen)
		keep(step, { talk: [...talk.slice(0, -1), { ...last, text: answer }] });
	else return refused("The owner has said nothing that waits for an answer");
	return undefined;
};

/** Drops an approval that was for other words. */
const isApproved = (step: Step): boolean => {
	const { approved } = step.draft;
	if (approved === step.words) return true;
	if (approved !== undefined) keep(step, { approved: undefined });
	return false;
};

const afterReading = async (
	step: Step,
	decisions: string | undefined,
	answer: string | undefined,
	hold: () => Promise<void>,
): Promise<Ending> => {
	const { name, words, place, say } = step;
	if (isApproved(step)) return cutApproved(name, words, place, say);
	if (!step.draft.review)
		keep(step, { review: (await review(step)) ?? { findings: "" } });
	else if (decisions !== undefined) {
		const listed = readDecisions(
			decisions,
			textAt(place.repoRoot, planFile(name), words),
		);
		if (!listed.ok)
			return refused(
				`${planFile(name)}: ${listed.problem}\n\n${DECISIONS_FORM}`,
			);
		const instead = answered(step, answer);
		if (instead) return instead;
		if (step.draft.settled === undefined) keep(step, { settled: step.plan });
		return discuss({ ...step, decisions: listed.decisions }, hold);
	}
	return afterReview(step);
};

/** Takes what the owner said in the chat, as if they had typed it in the window. It is never an agreement: only their own click is. */
export const heardInChat = async (
	target: string,
	text: string,
	place: Place,
	say: Step["say"],
): Promise<Ending> => {
	const name = planName(target);
	/** Their words come off the window first, so that nothing they click there can cross them. */
	const taken = await tellWindow(windowSocket(place), [
		"withdraw",
		name,
		"You answered in the chat. Your agent has it.",
	]);
	const read = readStep(name, place, say);
	if (!read.ok) return read.ending;
	const { step, decisions } = read;
	if (!step.draft.review || decisions === undefined)
		return refused(
			`Nothing in ${name} waits for the owner yet. Put what they said into ${planFile(name)}, then run: ratchet next ${name}`,
		);
	if (step.draft.approved === step.words)
		return refused(
			`The owner has approved ${name} already, and it is being made ready, so this was not noted. If it changes the plan, wait for that to end, mend ${planFile(name)}, then run: ratchet next ${name}`,
		);
	const listed = readDecisions(
		decisions,
		textAt(place.repoRoot, planFile(name), step.words),
	);
	const open = listed.ok
		? openQuestions({ ...step, decisions: listed.decisions })
		: [];
	const title = (taken?.ok && taken.text) || open[0]?.title || BUILD;
	const { settled = step.plan, shown } = step.draft;
	const questions = open.map((one) => one.title);
	/** What they last had in view stays as it was, so that nothing changed since is missed. */
	keep(step, { settled, shown: shown ?? { plan: step.plan, questions } });
	const ending = heard(step, title, text);
	await progress(place, `You said in the chat: ${text}`);
	return {
		...ending,
		text: `${ending.text}\nIf they simply agreed, say in that answer that the Agree button in the window is what records it.`,
	};
};

/** Does the one next step of a plan, or tells the agent to do it. Everything is worked out from files, so any session can carry on. */
export const next = async (
	target: string,
	answer: string | undefined,
	place: Place,
	say: (line: string) => void,
	hold: () => Promise<void>,
): Promise<Ending> => {
	const name = planName(target);
	if (!PlanIdSchema.safeParse(name).success)
		return refused(
			`Use only small letters, numbers and hyphens in the name: not ${name}`,
		);
	if (isCut(place.repoRoot, name) && !isAmended(place.repoRoot, name))
		return done(
			`${name} is approved and ready. Run, in the background: ratchet run ${name}`,
		);
	const read = readStep(name, place, say);
	if (!read.ok) return read.ending;
	return afterReading(read.step, read.decisions, answer, hold);
};
