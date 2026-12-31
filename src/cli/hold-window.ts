import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { isLive } from "../hitl/index.ts";
import type { Place } from "./command-types.ts";

/** This program, as it is run: compiled, or as its source. */
const MAIN = join(import.meta.dirname, `main${extname(import.meta.filename)}`);

/** Starts the window in a process of its own, so that it outlives the command that asked. Fails with what that process said if it ends. */
export const holdWindow = ({
	repoRoot,
	cacheFolder,
}: Pick<Place, "repoRoot" | "cacheFolder">): Promise<void> => {
	mkdirSync(cacheFolder, { recursive: true });
	const log = join(cacheFolder, "window.log");
	const out = openSync(log, "w");
	const child = spawn(process.execPath, [MAIN, "window", "open"], {
		cwd: repoRoot,
		detached: true,
		stdio: ["ignore", out, out],
	});
	closeSync(out);
	child.unref();
	return new Promise((_, reject) => {
		child.once("error", reject);
		child.once("exit", () =>
			reject(new Error(readFileSync(log, "utf8").trim())),
		);
	});
};

/** Has a window open for this project, starting one if need be. */
export const ensureWindow = async (
	socketPath: string,
	hold: () => Promise<void>,
): Promise<void> => {
	if (await isLive(socketPath)) return;
	const opened = new AbortController();
	const live = async () => {
		while (!opened.signal.aborted && !(await isLive(socketPath)))
			await wait(100);
	};
	try {
		await Promise.race([hold(), live()]);
	} finally {
		opened.abort();
	}
};
