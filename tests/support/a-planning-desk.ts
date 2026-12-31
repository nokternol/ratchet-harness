import { createServer } from "node:http";
import { join } from "node:path";
import { onTestFinished } from "vitest";
import { z } from "zod";
import type { Desk, Ending, Place } from "../../src/cli/command-types.ts";
import { ratchet } from "../../src/cli/ratchet.ts";
import { CUT_PROMPT } from "../../src/compiler/cut-prompt.ts";
import type { ModelEntrySchema } from "../../src/models/model-types.ts";
import {
	CHANGE_REVIEW_PROMPT,
	REVIEW_PROMPT,
} from "../../src/planning/guidance.ts";
import { aDraft } from "./a-draft.ts";
import { aGitRepo } from "./a-git-repo.ts";
import { aLockName } from "./a-lock.ts";
import { aRepo, putFile } from "./a-repo.ts";
import { aWindow } from "./a-window.ts";

/** A plan file that can be built, with these lines under Decisions. */
export const aPlanFile = ({
	approach = "Store it in a file",
	decisions,
	contract = "src/history.ts",
	headlines = ["adds one time"],
}: {
	/** What the plan's tests show, each with its reason after a bar if it has one. */
	readonly headlines?: readonly string[];
	readonly approach?: string;
	readonly decisions?: string;
	readonly contract?: string;
} = {}): string =>
	[
		"# Ask",
		"Keep a history of totals",
		"",
		"# Plan",
		approach,
		"",
		"## Contract",
		`### ${contract}`,
		"```ts",
		"export declare const total: (minutes: readonly number[]) => number;",
		"```",
		"## Tests",
		"### tests/history.spec.ts",
		"Judges: src/history.ts",
		...headlines.flatMap((one) => {
			const [name = "", because] = one.split(" | ");
			return [
				`#### ${name}`,
				...(because ? [`- Because: ${because}`] : []),
				"- Then: `expect(total([1])).toBe(1)`",
			];
		}),
		...(decisions === undefined ? [] : ["", "# Decisions", decisions]),
	].join("\n");

/** One decision, as a plan file puts it. */
export const aChoice = (title: string, words = `Shall I do ${title}?`) =>
	`### ${title}\n${words}`;

const Call = z.object({
	messages: z.tuple([
		z.object({ content: z.string() }),
		z.object({ content: z.string() }),
	]),
});

const Seen = z.object({
	type: z.literal("SET_DECISION"),
	title: z.string(),
	text: z.string(),
	talk: z.array(
		z.object({
			from: z.string(),
			text: z.string(),
			about: z.string().optional(),
			isNew: z.boolean().optional(),
		}),
	),
	short: z.unknown(),
});
const Step = z.object({ type: z.literal("PROGRESS"), text: z.string() });

/** What the owner read, as one string: the question, then what was said. */
const asRead = ({ title, text, talk }: z.infer<typeof Seen>): string =>
	[
		`${title}: ${text}`,
		...talk.map(
			({ from, text: said, about, isNew }) =>
				`${about ? `(${about}) ` : ""}${from}${isNew ? ", new" : ""}: ${said}`,
		),
	].join("\n\n");

const KINDS = {
	review: REVIEW_PROMPT,
	change: CHANGE_REVIEW_PROMPT,
	cut: CUT_PROMPT,
} as const;
type Kind = keyof typeof KINDS;

interface Telling {
	readonly planFile?: string;
	/** The plan file's name, inside plans/. */
	readonly fileName?: string;
	/** What the first review finds. */
	readonly review?: string;
	/** What a review of the changes finds. */
	readonly change?: string;
	/** The cutter's replies, in turn; the last one repeats. */
	readonly cuts?: readonly string[];
	/** What the owner does with each decision, in turn; after these they approve. "leave" closes the window, "wait" says nothing, and any other words are a reply. */
	readonly decides?: readonly string[];
	/** Called as each decision is shown, before it is answered. */
	readonly onShown?: (count: number) => void;
	/** Models listed before the strongest. */
	readonly others?: readonly z.input<typeof ModelEntrySchema>[];
}

const aCut = JSON.stringify({
	plan_id: "from-the-model",
	slices: [aDraft({ id: "history" })],
});

/** A model server that answers each call by what its system prompt asks for. */
const aStrongModel = async (
	replies: Readonly<Record<Kind, readonly string[]>>,
) => {
	const calls: { readonly system: string; readonly user: string }[] = [];
	const asked = (kind: Kind): string[] =>
		calls
			.filter(({ system }) => system.startsWith(KINDS[kind]))
			.map(({ user }) => user);
	const replyTo = (system: string): string | undefined => {
		const kind = (["review", "change", "cut"] as const).find((one) =>
			system.startsWith(KINDS[one]),
		);
		if (!kind) return undefined;
		return replies[kind][asked(kind).length - 1] ?? replies[kind].at(-1);
	};
	const server = createServer(async (request, response) => {
		let text = "";
		for await (const chunk of request) text += String(chunk);
		const [{ content: system }, { content: user }] = Call.parse(
			JSON.parse(text),
		).messages;
		calls.push({ system, user });
		const content = replyTo(system);
		if (content === undefined) {
			response.writeHead(500).end("No reply for this prompt");
			return;
		}
		response.end(
			JSON.stringify({
				choices: [{ finish_reason: "stop", message: { content } }],
			}),
		);
	});
	await new Promise<void>((resolve) =>
		server.listen(0, "127.0.0.1", () => resolve()),
	);
	onTestFinished(() => {
		server.closeAllConnections();
		server.close();
	});
	const { port } = z.object({ port: z.number() }).parse(server.address());
	return { url: `http://127.0.0.1:${port}/v1`, asked };
};

const saying = (does: string): object =>
	does === "approve"
		? { type: "DECIDE", action: does }
		: { type: "DECIDE", action: "reply", text: does };

/** A repo holding one plan file, the user's models, and a desk whose owner answers as told. */
export const aPlanningDesk = async ({
	planFile = aPlanFile(),
	fileName = "time-totals.md",
	review = "SOUND",
	change = "SOUND",
	cuts = [aCut],
	decides = [],
	others = [],
	onShown,
}: Telling = {}) => {
	const file = `plans/${fileName}`;
	const repoRoot = aGitRepo({ "package.json": "{}\n", [file]: planFile });
	const strong = await aStrongModel({
		review: [review],
		change: [change],
		cut: cuts,
	});
	const modelFolder = aRepo();
	putFile(
		modelFolder,
		"models.json",
		JSON.stringify([
			...others,
			{
				via: "openai",
				name: "strong",
				starts: "T3",
				url: strong.url,
				model: "strong",
			},
		]),
	);
	const place: Place = {
		repoRoot,
		cacheFolder: aRepo(),
		lockName: aLockName(),
		timeoutMs: 10_000,
		modelList: join(modelFolder, "models.json"),
		env: { PATH: process.env.PATH },
	};
	let opened = 0;
	let shown = 0;
	const desk: Desk = {
		page: "<p>Decide</p>",
		openInEditor: async () => {},
		openWindow: async (url) => {
			const window = await aWindow(url);
			if (!window) throw new Error("The window was turned away");
			opened += 1;
			void window.isLetGo().then(async () => {
				for (const one of await window.hears(0)) {
					const seen = Seen.safeParse(one);
					if (seen.success) {
						saw.push(asRead(seen.data));
						shorts.push({ title: seen.data.title, ...Object(seen.data.short) });
					}
					const step = Step.safeParse(one);
					if (step.success) steps.push(step.data.text);
				}
			});
			const before = shown;
			const answer = async () => {
				for (;;) {
					await window.isAsked(shown - before + 1);
					const does = decides[shown] ?? "approve";
					shown += 1;
					onShown?.(shown);
					if (does === "leave") return window.leaves();
					if (does !== "wait") window.says(saying(does));
				}
			};
			void answer();
		},
	};
	const saw: string[] = [];
	const shorts: { readonly title: string; readonly changes?: object }[] = [];
	const steps: string[] = [];
	const said: string[] = [];
	const say = (line: string): void => {
		said.push(line);
	};
	const runs = (...words: string[]): Promise<Ending> =>
		ratchet(
			words,
			place,
			say,
			() => desk,
			async () => {
				await ratchet(
					["window", "open"],
					place,
					() => {},
					() => desk,
				);
			},
		);
	return {
		repoRoot,
		file,
		place,
		desk,
		say,
		said,
		asked: strong.asked,
		/** How many windows the owner was shown. */
		windows: () => opened,
		/** How many decisions the owner was shown. */
		shown: () => shown,
		/** What each window showed, once it has gone. */
		saw,
		/** The plan in short, as it stood beside each decision. */
		shorts,
		/** What the owner was told while nothing waited for them. */
		steps,
		runs,
		/** Runs next until the plan has been reviewed. */
		reviewed: () => runs("next", "time-totals"),
	};
};
