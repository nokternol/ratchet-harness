import type { FoundLine } from "../gates/index.ts";

/** What a reviewer may be shown beyond what it was sent. */
export interface Looking {
	/** Every file that git does not ignore. Nothing else may be sent. */
	readonly repoFiles: readonly string[];
	readonly read: (path: string) => string | undefined;
	readonly find: (words: string) => Promise<readonly FoundLine[]>;
}

const REQUEST = /^[\s>*-]*`?(OPEN|FIND)\s+(.+?)`?\s*$/;
const MOST_REQUESTS = 20;
/** The most lines that one search gives back. */
const MOST_LINES = 200;
/** Words around the requests that still leave it a request, such as "Let me check". */
const MOST_CHATTER = 3;

interface Request {
	readonly verb: string;
	readonly what: string;
}

/** What a reply asks to see. Nothing when it is an answer, even one that quotes such a line. */
export const requestsIn = (reply: string): readonly Request[] => {
	const lines = reply
		.split("\n")
		.filter((line) => line.trim() && !line.trim().startsWith("```"));
	const requests = lines.flatMap((line) => {
		const [, verb, what] = REQUEST.exec(line) ?? [];
		return verb && what ? [{ verb, what }] : [];
	});
	return lines.length - requests.length > MOST_CHATTER ? [] : requests;
};

const found = (lines: readonly FoundLine[]): string => {
	if (lines.length === 0) return "No line holds these words.";
	const shown = lines
		.slice(0, MOST_LINES)
		.map(({ path, line, text }) => `${path}:${line}: ${text.slice(0, 300)}`);
	const left = lines.length - shown.length;
	return [...shown, ...(left > 0 ? [`and ${left} more lines`] : [])].join("\n");
};

/** Fetches what was asked for, as much as fits in this many characters. */
export const lookUp = async (
	requests: readonly Request[],
	{ repoFiles, read, find }: Looking,
	room: number,
): Promise<string> => {
	let left = room;
	const parts: string[] = [];
	for (const { verb, what } of requests.slice(0, MOST_REQUESTS)) {
		const text =
			verb === "FIND"
				? found(await find(what))
				: ((repoFiles.includes(what) ? read(what) : undefined) ??
					"There is no such file that you may read.");
		const fits = text.length <= left;
		if (fits) left -= text.length;
		parts.push(`## ${verb} ${what}\n${fits ? text : "Too long to include."}`);
	}
	if (requests.length > MOST_REQUESTS)
		parts.push(`Only the first ${MOST_REQUESTS} were looked up.`);
	return parts.join("\n\n");
};
