import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { formatMinimalFixTask } from "../gates/index.ts";
import { loadPage, thisComputer } from "../hitl/index.ts";
import { showModels, userModels } from "../models/index.ts";
import { check } from "./check.ts";
import type { Desk, Ending, Place } from "./command-types.ts";
import { holdWindow } from "./hold-window.ts";
import { init } from "./init.ts";
import { next } from "./next.ts";
import { run } from "./run.ts";
import { start } from "./start.ts";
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
		if (command === "run" && target && more.length === 0)
			return await run(target, place, say);
		if (command === "start" && target && more.length > 0)
			return await start(target, more.join(" "), place);
		if ((command === "next" || command === "approve") && target)
			return await next(target, more.join(" ") || undefined, place, say, hold);
		if (command === "window")
			return await window(args.slice(1), place, desk, say);
		switch (args.join(" ")) {
			case "check":
				return await checking(place, false);
			case "check --fresh":
				return await checking(place, true);
			case "init":
				return await init(place);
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
