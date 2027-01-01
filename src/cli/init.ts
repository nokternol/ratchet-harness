import { existsSync } from "node:fs";
import { join } from "node:path";
import { SETTINGS_FILE } from "../core/index.ts";
import { toolRunner } from "../gates/index.ts";
import { repoFiles } from "../git/index.ts";
import { userModels } from "../models/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { isLanguagePack, loadPack, SETTINGS_FORM } from "./load-pack.ts";
import { companyAtWork, reviewersFor } from "./reviewer.ts";
import { projectVersion, putSkills } from "./skill-file.ts";
import { staleSettings } from "./stale-settings.ts";
import { changesSince, VERSION } from "./version.ts";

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
	`Ask the owner which models they have and want used, then write ${path}, cheapest first. "starts" is the hardest work a model may begin: T1 for one plain file, T2 for several files or outside services, T3 for work that could do lasting harm. Work that a model cannot finish, or has no allowance left for, goes to the next in the list, so list all they have. Among models of the same strength, put last those of the company whose agent the owner plans with, as planning already uses its allowance. For example:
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
		const reviewers = reviewersFor(models, env);
		const inTurn = reviewers.map(({ model }) => model.name).join(", then ");
		const hasOutside = reviewers.some(
			({ model }) => model.via !== companyAtWork(env),
		);
		return [
			ready(`Models, cheapest first: ${names}`),
			ready(
				hasOutside
					? `Who reviews the plans that you make, each if the one before gives no answer: ${inTurn}`
					: `${inTurn ? `${inTurn}, started afresh, reviews the plans that you make, as no` : "Nobody else reviews the plans, as no"} model from another company is listed that may start T3. That is allowed, but a second company catches more. To add one, the owner signs in to its command (codex or agy) and lists it with "starts": "T3". Nothing else is needed: no MCP server or bridge, as the harness starts the command itself and fetches what the reviewer asks to see`,
			),
		];
	} catch (error) {
		return [toDo(`${why(error)}. ${listForm(modelList)}`)];
	}
};

const aboutProject = async ({
	repoRoot,
	timeoutMs,
	env,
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
		const files = await repoFiles(toolRunner(timeoutMs), repoRoot);
		return [
			...staleSettings({ repoRoot, pack, files, path: env.PATH ?? "" }).map(
				toDo,
			),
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
	const before = projectVersion(place.repoRoot);
	const made = putSkills(place.repoRoot);
	const found = [...aboutModels(place), ...(await aboutProject(place))];
	const missing = found.filter(({ isReady }) => !isReady);
	const steps = missing.map(({ text }, i) => `${i + 1}. ${text}`);
	return {
		exitCode: missing.length === 0 ? 0 : 1,
		text: [
			`ratchet ${VERSION}`,
			...made,
			...(before ? changesSince(before) : []),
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
						"Then the owner starts a new session with their agent here and asks it to use ratchet, with what they want. In Claude Code that is: /ratchet <what they want>",
					]),
		].join("\n"),
	};
};
