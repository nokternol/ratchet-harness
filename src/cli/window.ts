import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { PLANS_FOLDER } from "../core/index.ts";
import { toolRunner } from "../gates/index.ts";
import { repoFiles } from "../git/index.ts";
import {
	DRIVER_USE,
	type DrivenDeskRequest,
	drivenDesk,
	tellWindow,
} from "../hitl/index.ts";
import type { Desk, Ending, Place } from "./command-types.ts";

/** Where this project's window is reached. Only this user can open the folder. */
export const windowSocket = ({
	cacheFolder,
	repoRoot,
}: Pick<Place, "cacheFolder" | "repoRoot">): string => {
	const folder = join(cacheFolder, "windows");
	mkdirSync(folder, { recursive: true, mode: 0o700 });
	const project = createHash("sha256").update(repoRoot).digest("hex");
	return join(folder, `${project.slice(0, 12)}.sock`);
};

/** All that this project's window needs. */
export const windowRequest = async (
	place: Place,
	desk: Desk,
): Promise<DrivenDeskRequest> => {
	const runTool = toolRunner(place.timeoutMs);
	return {
		...desk,
		repoRoot: place.repoRoot,
		/** The harness's own notes are nothing to browse. */
		files: (await repoFiles(runTool, place.repoRoot)).filter(
			(path) => !path.startsWith(`${PLANS_FOLDER}/`),
		),
		runTool,
		socketPath: windowSocket(place),
	};
};

/** Opens the window and stays until it goes, or drives the one that is open. */
export const window = async (
	words: readonly string[],
	place: Place,
	desk: () => Desk,
	say: (line: string) => void,
): Promise<Ending> => {
	if (words.length === 0) return { exitCode: 2, text: DRIVER_USE };
	if (words.length === 1 && words[0] === "open") {
		const opened = await drivenDesk(await windowRequest(place, desk()));
		say("open");
		await opened.gone;
		return { exitCode: 0, text: "The window is closed" };
	}
	const reply = await tellWindow(windowSocket(place), words);
	if (!reply)
		return {
			exitCode: 2,
			text: "No window is open. Run: ratchet window open",
		};
	return { exitCode: reply.ok ? 0 : 2, text: reply.text };
};
