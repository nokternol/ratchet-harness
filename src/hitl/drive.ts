import type { RunTool } from "../gates/index.ts";
import type { Act } from "./driver-line.ts";
import type { Decision, OpenDesk, Shown, ShownDecision } from "./hitl-types.ts";
import { BesideSchema } from "./protocol.ts";
import { readPlace, readProjectFile } from "./read-place.ts";

/** The tab that holds the driver's words. */
export const ANSWER = "Answer";

export const DRIVER_USE =
	"Use: ratchet window open | file <path>[:<line>[-<line>]] | diff <path> [<commit>] | close <tab> | say <text> [<title of the decision it is for>] | decide <title> <words> [<number>/<total>] | shut";

interface Driven {
	readonly repoRoot: string;
	readonly runTool: RunTool;
	readonly desk: OpenDesk;
}

interface Unheard {
	/** All that the driver asked with, word for word. */
	readonly asked: string;
	readonly answer: Promise<Decision>;
	given?: Decision;
}

interface Verb {
	/** The fewest words it takes, and the most. */
	readonly least: number;
	readonly most: number;
	/** Gives what to tell the driver. */
	act(
		words: readonly string[],
		connected: () => boolean,
	): Promise<string> | string;
}

const inWords = (answer: Decision): string =>
	answer.action === "reply" ? `reply: ${answer.text}` : answer.action;

/** Does what one command asks of the window, and says how it went. */
export const drive = ({ repoRoot, runTool, desk }: Driven): Act => {
	const read = (path: string) => readProjectFile(repoRoot, path);
	const shown = (command: Shown): string => {
		desk.show(command);
		return "shown";
	};
	const git = (...args: string[]) =>
		runTool({ tool: "git", args, cwd: repoRoot });

	const showFile = (text: string): string =>
		shown({ type: "OPEN_FILE", ...readPlace(repoRoot, text) });

	const showChange = async (path: string, commit = "HEAD"): Promise<string> => {
		const after = read(path);
		const found = await git(
			...["rev-parse", "--verify", "--quiet", "--end-of-options"],
			`${commit}^{commit}`,
		);
		if (found.exitCode !== 0) throw new Error(`There is no commit ${commit}`);
		const at = found.stdout.trim();
		const held = await git("ls-tree", "--name-only", at, "--", path);
		if (held.exitCode !== 0) throw new Error(`git could not look for ${path}`);
		if (held.stdout === "")
			return shown({ type: "SHOW_DIFF", path, before: "", after });
		const earlier = await git("show", `${at}:./${path}`);
		if (earlier.exitCode !== 0)
			throw new Error(`git could not read the earlier ${path}`);
		const before = earlier.stdout;
		return shown({ type: "SHOW_DIFF", path, before, after });
	};

	/** The plan whose decision was asked last. */
	let asking = "";
	/** Answers that no driver has heard, by plan and title. */
	const unheard = new Map<string, Unheard>();
	const ask = (plan: string, shown: ShownDecision): Promise<Decision> => {
		asking = plan;
		return desk.decide(shown);
	};
	const decide: Verb["act"] = async (words, connected) => {
		const [title, text, of = "1/1", plan = "", , extra = "{}"] = words;
		const place = /^(\d+)\/(\d+)$/.exec(of);
		if (!title || !text || !place) throw new Error(DRIVER_USE);
		const about = JSON.stringify([plan, title]);
		const asked = JSON.stringify(words);
		const kept = unheard.get(about);
		/** Their words always reach the driver. Their agreement holds only for what they were shown. */
		const holds =
			kept && (kept.asked === asked || kept.given?.action === "reply");
		const [index, total] = [Number(place[1]), Number(place[2])];
		const beside = BesideSchema.parse(JSON.parse(extra));
		const one = holds
			? kept
			: { asked, answer: ask(plan, { title, text, index, total, ...beside }) };
		if (holds || desk.waitingFor() === title) unheard.set(about, one);
		const given = await one.answer;
		one.given = given;
		const isHeard = connected() || given.action === "replaced";
		if (isHeard && unheard.get(about) === one) unheard.delete(about);
		return inWords(given);
	};

	/** Gives the title of the decision that was waiting for this plan, or nothing. */
	const withdraw = (plan: string, why: string): string => {
		const title = asking === plan ? desk.waitingFor() : undefined;
		if (title === undefined) return "";
		desk.withdraw(why);
		return title;
	};

	const say = (content: string, title?: string): string => {
		if (title !== undefined && desk.waitingFor() !== title)
			throw new Error(`"${title}" is no longer waiting, so this was not shown`);
		return shown({ type: "OPEN_FILE", path: ANSWER, content });
	};

	const verbs: Readonly<Record<string, Verb>> = {
		/** The last three say which plan it is for, which version of that plan, and what stands beside it, as JSON. */
		decide: { least: 2, most: 6, act: decide },
		shut: { least: 0, most: 0, act: () => desk.shut().then(() => "shut") },
		withdraw: {
			...{ least: 2, most: 2 },
			act: ([plan = "", why = ""]) => withdraw(plan, why),
		},
		progress: {
			...{ least: 1, most: 1 },
			act: ([text = ""]) => shown({ type: "PROGRESS", text }),
		},
		/** The plan as it was and as it is, in a tab of this name. */
		compare: {
			...{ least: 3, most: 3 },
			act: ([path = "", before = "", after = ""]) =>
				shown({ type: "SHOW_DIFF", path, before, after }),
		},
		file: { least: 1, most: 1, act: ([place = ""]) => showFile(place) },
		diff: {
			...{ least: 1, most: 2 },
			act: ([path = "", commit]) => showChange(path, commit),
		},
		close: {
			...{ least: 1, most: 1 },
			act: ([path = ""]) => shown({ type: "CLOSE_TAB", path }),
		},
		say: {
			...{ least: 1, most: 2 },
			act: ([content = "", title]) => say(content, title),
		},
	};

	return async ([name = "", ...words], connected) => {
		const verb = Object.hasOwn(verbs, name) ? verbs[name] : undefined;
		if (!verb || words.length < verb.least || words.length > verb.most)
			throw new Error(DRIVER_USE);
		return verb.act(words, connected);
	};
};
