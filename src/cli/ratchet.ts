import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { formatMinimalFixTask } from "../gates/index.ts";
import { loadPage, thisComputer } from "../hitl/index.ts";
import { showModels, userModels } from "../models/index.ts";
import { check } from "./check.ts";
import type { Desk, Ending, Place } from "./command-types.ts";
import { holdWindow } from "./hold-window.ts";
import { init } from "./init.ts";
import { heardInChat, next } from "./next.ts";
import { pickUp } from "./pick-up.ts";
import { replay, replayed } from "./replay.ts";
import { run } from "./run.ts";
import { projectVersion } from "./skill-file.ts";
import { start } from "./start.ts";
import { tickets } from "./tickets.ts";
import { update } from "./update.ts";
import { mismatch, VERSION } from "./version.ts";
import { welcome } from "./welcome.ts";
import { window } from "./window.ts";

const sourceLine = (repoRoot: string, file: string, line: number) => {
	try {
		return readFileSync(resolve(repoRoot, file), "utf8").split("\n")[line - 1];
	} catch {
		return undefined;
	}
};

/** Where `npm run build` puts the page of the decision window. */
const PAGE = join(
	import.meta.dirname,
	"../../packages/presenter/dist/index.html",
);

const defaultDesk = (place: Place): Desk => ({
	page: loadPage(PAGE),
	...thisComputer(place.env.PATH ?? ""),
});

const checking = async (place: Place, fresh: boolean): Promise<Ending> => {
	const result = await check({ ...place, fresh });
	if (result.passed) return { exitCode: 0, text: "passed" };
	return {
		exitCode: 1,
		text: formatMinimalFixTask(result.packet, (file, line) =>
			sourceLine(place.repoRoot, file, line),
		),
	};
};

const showing = async ({
	modelList,
	env,
	timeoutMs,
}: Place): Promise<Ending> => {
	const models = userModels({ listPath: modelList, env, timeoutMs });
	const { allAnswer, text } = await showModels(models);
	return { exitCode: allAnswer ? 0 : 1, text };
};

/** The commands that need nothing but the plan or ticket they are about. */
const aboutOne = (
	command: string | undefined,
	target: string,
	place: Place,
): Promise<Ending> | undefined => {
	switch (command) {
		case "tickets":
			return tickets(target, place);
		case "pickup":
			return pickUp(target, place);
		default:
			return undefined;
	}
};

/** The commands about one plan. Gives nothing when it is none of them. */
const withPlan = (
	command: string | undefined,
	target: string,
	words: string,
	place: Place,
	say: (line: string) => void,
	hold: () => Promise<void>,
): Promise<Ending> | undefined => {
	const project = projectVersion(place.repoRoot);
	for (const line of project ? mismatch(project) : []) say(line);
	if (command === "next" || command === "approve")
		return next(target, words || undefined, place, say, hold);
	if (command === "run" && ["", "--fresh"].includes(words))
		return run(target, place, say, {
			fresh: words !== "",
			replayStep: (step) => replayed(target, step, place),
		});
	if (command === "replay") return replay(target, words, place, say);
	if (words) {
		if (command === "start") return start(target, words, place);
		if (command === "heard") return heardInChat(target, words, place, say);
		return undefined;
	}
	return aboutOne(command, target, place);
};

export const ratchet = async (
	args: readonly string[],
	place: Place,
	/** Tells the user what has happened so far. */
	say: (line: string) => void = () => {},
	/** Makes the window where the owner decides. */
	desk: () => Desk = () => defaultDesk(place),
	/** Opens that window and stays until it goes. */
	hold: () => Promise<void> = () => holdWindow(place),
): Promise<Ending> => {
	const [command, target, ...more] = args;
	try {
		const planned = target
			? withPlan(command, target, more.join(" "), place, say, hold)
			: undefined;
		if (planned) return await planned;
		if (command === "window")
			return await window(args.slice(1), place, desk, say);
		switch (args.join(" ")) {
			case "check":
				return await checking(place, false);
			case "check --fresh":
				return await checking(place, true);
			case "init":
				return await init(place);
			case "version":
			case "--version":
				return { exitCode: 0, text: VERSION };
			case "update":
				return await update();
			case "models":
				return await showing(place);
			default:
				return {
					exitCode: args.length === 0 ? 0 : 2,
					text: welcome(place.repoRoot),
				};
		}
	} catch (error) {
		return {
			exitCode: 2,
			text: error instanceof Error ? error.message : String(error),
		};
	}
};
