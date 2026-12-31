import type { ToolCommand, ToolRun } from "../../src/gates/gate-types.ts";

/** A stand-in for running a program: it always ends this way, and remembers how it was started. */
export const aTool = (stdout: string, exitCode = 0) => {
	const started: ToolCommand[] = [];
	const runTool = async (command: ToolCommand): Promise<ToolRun> => {
		started.push(command);
		return { exitCode, stdout };
	};
	return { runTool, started };
};
