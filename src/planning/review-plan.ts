import type { LlmClient } from "../core/index.ts";
import { CHANGE_REVIEW_PROMPT, REVIEW_PROMPT } from "./guidance.ts";
import { namesFile } from "./names-file.ts";

/** The most code, in characters, that a reviewer is sent. */
const MOST_CODE = 300_000;

/** Files at the root that say how a project is built, in any language. A plan takes them on trust. */
const BUILD_FILE =
	/^(?:[^/]+\.(?:toml|mod|gradle|kts|csproj|fsproj|sln|cabal|gemspec|podspec)|(?:package|tsconfig|composer|deno|ratchet)\.json|pom\.xml|setup\.(?:py|cfg)|requirements\.txt|build\.(?:sbt|zig)|mix\.exs|Gemfile|Makefile|CMakeLists\.txt|Package\.swift)$/;

interface Reviewing {
	readonly model: LlmClient;
	readonly ask: string;
	readonly plan: string;
	/** Every file that git does not ignore. Nothing else may be sent. */
	readonly repoFiles: readonly string[];
	readonly read: (path: string) => string | undefined;
	/** The plan as it was, and what the owner has said since. */
	readonly change?: { readonly before: string; readonly said: string };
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

/** Has another model attack a plan, or what a change to it broke, with the code in front of it. */
export const reviewPlan = (reviewing: Reviewing): Promise<string> => {
	const { model, ask, plan, change, repoFiles } = reviewing;
	const plans = change
		? [
				`# What the owner said\n${change.said}`,
				`# The plan before\n${change.before}`,
				`# The plan now\n${plan}`,
			]
		: [`# The plan\n${plan}`];
	return model.complete({
		system: change ? CHANGE_REVIEW_PROMPT : REVIEW_PROMPT,
		user: [
			`# The ask, word for word\n${ask}`,
			...plans,
			`# The code it names\n${codeFor(reviewing)}`,
			`# Every file in the project\n${repoFiles.join("\n")}`,
		].join("\n\n"),
	});
};

export const isSound = (findings: string): boolean =>
	/^\W*sound\W*$/i.test(findings);
