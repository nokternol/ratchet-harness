import { askForText, type LlmClient } from "../core/index.ts";
import {
	CHANGE_REVIEW_PROMPT,
	REVIEW_PROMPT,
	REVIEW_TOOLS,
} from "./guidance.ts";
import { type Looking, lookUp, requestsIn } from "./look-up.ts";
import { namesFile } from "./names-file.ts";

/** The most code, in characters, that a reviewer is sent. */
const MOST_CODE = 300_000;

/** Files at the root that say how a project is built, in any language. A plan takes them on trust. */
const BUILD_FILE =
	/^(?:[^/]+\.(?:toml|mod|gradle|kts|csproj|fsproj|sln|cabal|gemspec|podspec)|(?:package|tsconfig|composer|deno|ratchet)\.json|pom\.xml|setup\.(?:py|cfg)|requirements\.txt|build\.(?:sbt|zig)|mix\.exs|Gemfile|Makefile|CMakeLists\.txt|Package\.swift)$/;

/** How many times a reviewer may ask to see more. */
const MOST_LOOKS = 3;

interface Reviewing extends Looking {
	readonly model: LlmClient;
	readonly ask: string;
	readonly plan: string;
	/** The plan as it was, and what the owner has said since. */
	readonly change?: {
		readonly before: string;
		readonly said: string;
		/** What the edit did, worked out by code. */
		readonly did: string;
	};
	/** What this project adds to what the reviewer is told. */
	readonly also?: string;
}

/** The files that the plan names and the project's settings, as they are now, as many as fit. */
const codeFor = ({ plan, repoFiles, read }: Reviewing): string => {
	let room = MOST_CODE;
	const left: string[] = [];
	const parts: string[] = [];
	for (const path of repoFiles.filter(
		(one) => BUILD_FILE.test(one) || namesFile(plan, one),
	)) {
		const text = read(path);
		if (text === undefined) continue;
		if (text.length > room) left.push(path);
		else {
			room -= text.length;
			parts.push(`## ${path}\n${text}`);
		}
	}
	if (left.length > 0) parts.push(`Too long to include: ${left.join(", ")}`);
	return parts.join("\n\n") || "The plan names no file that exists yet.";
};

/** Has another model attack a plan, or what a change to it broke. It starts with the code the plan names, and may ask to see more. */
export const reviewPlan = async (reviewing: Reviewing): Promise<string> => {
	const { model, ask, plan, change, repoFiles, also = "" } = reviewing;
	const plans = change
		? [
				`# What the owner said\n${change.said}`,
				`# What the edit did, worked out by code\n${change.did}`,
				`# The plan before\n${change.before}`,
				`# The plan now\n${plan}`,
			]
		: [`# The plan\n${plan}`];
	const system = `${change ? CHANGE_REVIEW_PROMPT : REVIEW_PROMPT}\n\n${REVIEW_TOOLS}${also}`;
	let user = [
		`# The ask, word for word\n${ask}`,
		...plans,
		`# The code it names\n${codeFor(reviewing)}`,
		`# Every file in the project\n${repoFiles.join("\n")}`,
	].join("\n\n");
	for (let looks = 1; ; looks += 1) {
		const reply = await askForText(model, { system, user });
		const requests = requestsIn(reply);
		if (requests.length === 0) return reply;
		if (looks > MOST_LOOKS)
			throw new Error(
				"The reviewer kept asking to see more and gave no findings, so the plan is not reviewed. Run this again",
			);
		const seen = await lookUp(requests, reviewing, MOST_CODE / MOST_LOOKS);
		const left = MOST_LOOKS - looks;
		user += `\n\n# What you asked to see\n${seen}\n\n${left > 0 ? `You can ask ${left} more times, or give your findings.` : "You cannot ask again. Give your findings now."}`;
	}
};

export const isSound = (findings: string): boolean =>
	/^\W*sound\W*$/i.test(findings);
