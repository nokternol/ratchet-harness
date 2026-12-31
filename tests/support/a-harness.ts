import { type ChildProcess, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { onTestFinished, vi } from "vitest";
import { aRepo } from "./a-repo.ts";

const source = (path: string): string =>
	JSON.stringify(new URL(`../../src/${path}`, import.meta.url).href);

/** A tool that writes its process id in tool.txt, then does nothing for 30 seconds. */
const TOOL = `require("node:fs").writeFileSync("tool.txt", String(process.pid)); setTimeout(() => {}, 30_000);`;
const STUBBORN = `for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => {}); ${TOOL}`;
/** A tool that starts TOOL as a program of its own. */
const PARENT = `require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(TOOL)}], { stdio: "ignore" }); setTimeout(() => {}, 30_000);`;
const starting = (tool: string): string => `
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { trackGroup } from ${source("gates/track-group.ts")};
const tool = spawn(process.execPath, ["-e", ${JSON.stringify(tool)}], { detached: true, stdio: "ignore" });
const letGo = trackGroup(tool.pid);
setInterval(() => {}, 1000);
`;
const HARNESS = {
	/** Starts the tool itself, and tracks it. */
	tracked: starting(TOOL),
	/** The same, with a tool that ignores every polite request to end. */
	stubborn: starting(STUBBORN),
	/** The same, with a tool that starts another program. toolPid is that program. */
	parent: starting(PARENT),
	/** The same, but the harness exits by itself soon after the tool has started. */
	exits: `${starting(TOOL)}setInterval(() => existsSync("tool.txt") && setTimeout(() => process.exit(1), 300), 50);`,
	/** Starts the tool itself, tracks it, then lets it go. */
	"let go": `${starting(TOOL)}letGo();`,
	/** Starts the tool with toolRunner. */
	run: `
import { toolRunner } from ${source("gates/tool-runner.ts")};
await toolRunner(30_000)({ tool: process.execPath, args: ["-e", ${JSON.stringify(TOOL)}], cwd: process.cwd() });
`,
};

export const isRunning = (pid: number): boolean => {
	try {
		return process.kill(pid, 0);
	} catch {
		return false;
	}
};

/** Waits for a process to end. Gives false when it is still there after 3 seconds. */
export const untilGone = (pid: number): Promise<boolean> =>
	vi.waitUntil(() => !isRunning(pid), { timeout: 3_000 }).catch(() => false);

/** The signal that ended a process, once it has ended. */
export const untilEnded = (child: ChildProcess): Promise<unknown> =>
	new Promise((resolve) =>
		child.on("close", (_code, signal) => resolve(signal)),
	);

/** Another process that plays the harness, with a tool running in a group of its own. */
export const aHarnessWithTool = async (
	how: keyof typeof HARNESS,
): Promise<{ harness: ChildProcess; toolPid: number }> => {
	const cwd = aRepo();
	const harness = spawn(
		process.execPath,
		["--input-type=module", "-e", HARNESS[how]],
		{ cwd, stdio: ["ignore", "ignore", "inherit"] },
	);
	const toolPid = await vi.waitFor(
		() => {
			const pid = Number(readFileSync(join(cwd, "tool.txt"), "utf8"));
			if (!pid) throw new Error("the tool has not started");
			return pid;
		},
		{ timeout: 4_000 },
	);
	onTestFinished(() => {
		harness.kill("SIGKILL");
		if (isRunning(toolPid)) process.kill(toolPid, "SIGKILL");
	});
	return { harness, toolPid };
};
