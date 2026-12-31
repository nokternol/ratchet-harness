import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SETTINGS_FILE } from "../core/index.ts";
import { toolRunner } from "../gates/index.ts";
import { userModels } from "../models/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { isLanguagePack, loadPack, SETTINGS_FORM } from "./load-pack.ts";
import { outsideReviewer } from "./reviewer.ts";

/** All an agent is told outside the command itself, so that nothing here can go out of date. The blank line keeps Biome from calling it badly laid out. */
const SKILL = `---

name: ratchet
description: Plans a software change with its owner, then has cheap models build it. Use for a new feature, or any change that needs a plan. Not for small edits.
---

Run \`ratchet\` in the project's folder and do what it prints. It names each next step.

\`ratchet next\` waits for the owner, and \`ratchet run\` builds, so run those in the background and carry on when they end.

If there is no \`ratchet\` command, it is not installed on this computer. Tell the owner, and ask if you may install it. The README at https://github.com/nokternol/ratchet-harness says how. Do not install anything else of that name.
`;

/** Where Claude Code looks, then where other agents do. */
const PLACES = [
	".claude/skills/ratchet/SKILL.md",
	".agents/skills/ratchet/SKILL.md",
];

const putSkill = (repoRoot: string, path: string): string => {
	const file = join(repoRoot, path);
	if (existsSync(file))
		return readFileSync(file, "utf8") === SKILL
			? `${path} is there already`
			: `${path} is there with other words, so it was left alone`;
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, SKILL);
	return `Made ${path}`;
};

/** Something that is ready, or that the agent must see to with the owner. */
interface Finding {
	readonly isReady: boolean;
	readonly text: string;
}
const ready = (text: string): Finding => ({ isReady: true, text });
const toDo = (text: string): Finding => ({ isReady: false, text });
const why = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

const listForm = (path: string): string =>
	`Ask the owner which models they have and want used, then write ${path}, cheapest first. "starts" is the hardest work a model may begin: T1 for one plain file, T2 for several files or outside services, T3 for work that could do lasting harm. Work that a model cannot finish goes to the next in the list. For example:
[
  { "name": "small", "via": "claude", "model": "haiku", "starts": "T2" },
  { "name": "strong", "via": "claude", "model": "opus", "starts": "T3" }
]
"via" is claude, codex or agy, for a command they have signed in to. It is openai for any server that speaks that format, which also needs "url", and "key_env" to name the variable that holds its key. Never write a key in the file.`;

const aboutModels = ({ modelList, env, timeoutMs }: Place): Finding[] => {
	try {
		const models = userModels({ listPath: modelList, env, timeoutMs });
		const names = models.map(({ name }) => name).join(", ");
		if (!existsSync(modelList))
			return [
				toDo(
					`List the models. Without a list, the strongest model does the cheap work too. These commands are installed: ${names}. ${listForm(modelList)}`,
				),
			];
		const reviewer = outsideReviewer(models, { CLAUDECODE: "1" });
		return [
			ready(`Models, cheapest first: ${names}`),
			ready(
				reviewer
					? `${reviewer.name} reviews the plans that Claude makes`
					: "No model from another company is listed that may start T3, so nobody else reviews the plans. That is allowed, and a second company catches more",
			),
		];
	} catch (error) {
		return [toDo(`${why(error)}. ${listForm(modelList)}`)];
	}
};

const aboutProject = async ({
	repoRoot,
	timeoutMs,
}: Place): Promise<Finding[]> => {
	if (!existsSync(join(repoRoot, ".git")))
		return [
			toDo(
				"This folder is not the root of a git project. Run git init, or go to the root",
			),
		];
	try {
		const pack = (await loadPack(repoRoot))({
			runTool: toolRunner(timeoutMs),
			scope: { kind: "all" },
			pendingOracles: [],
			changedLines: [],
		});
		const stages = (["build", "lint", "test"] as const).filter(
			(stage) => !pack.notUsed?.includes(stage),
		);
		const missing = isLanguagePack(pack)
			? (pack.missingTools?.(repoRoot, stages) ?? [])
			: [];
		return [
			missing.length > 0
				? toDo(
						`Add what the checks need, with the project's own package manager and at exact versions: ${missing.join("; ")}. If this project uses other tools, name their commands instead. ${SETTINGS_FORM}\nA check that the owner does not want is switched off with "lint": false.`,
					)
				: ready("The project has the tools that the checks need"),
		];
	} catch (error) {
		return [toDo(why(error))];
	}
};

/** Tells agents in this project about the harness, and leads one through what is still missing. */
export const init = async (place: Place): Promise<Ending> => {
	const made = PLACES.map((path) => putSkill(place.repoRoot, path));
	const found = [...aboutModels(place), ...(await aboutProject(place))];
	const missing = found.filter(({ isReady }) => !isReady);
	const steps = missing.map(({ text }, i) => `${i + 1}. ${text}`);
	return {
		exitCode: missing.length === 0 ? 0 : 1,
		text: [
			...made,
			...found.filter(({ isReady }) => isReady).map(({ text }) => text),
			"",
			...(missing.length > 0
				? [
						"Still to do, with the owner. Ask before you install anything, or list a model that costs money:",
						...steps,
						"",
						"Then run: ratchet init",
					]
				: [
						`If other checks must also pass here, such as security, contracts or end-to-end tests, ask the owner about each. Add it to "checks" in ${SETTINGS_FILE} under a name of its own, with "failure", a regular expression that finds the file, line and message in a line of its output. List the files it rests on under "protects".`,
						"",
						"All is in place. Prove it, and mend what fails before the first plan:",
						"- ratchet models: asks each model for a short answer",
						"- ratchet check --fresh: runs the project's own checks",
						"",
						"Then the owner starts a new Claude Code session here and types: /ratchet <what they want>",
					]),
		].join("\n"),
	};
};
