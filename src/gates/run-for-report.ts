import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { RunTool, ToolCommand } from "./gate-types.ts";

export const runForReport = async (
	runTool: RunTool,
	command: ToolCommand,
	reportFile: string,
): Promise<{
	readonly exitCode: number;
	readonly report: string | undefined;
	/** What the tool printed, which may say why there is no report. */
	readonly stdout: string;
}> => {
	const fullPath = join(command.cwd, reportFile);
	await rm(fullPath, { force: true });
	const result = await runTool(command);
	let report: string | undefined;
	try {
		report = await readFile(fullPath, "utf8");
	} catch {
		report = undefined;
	}
	return { ...result, report };
};
