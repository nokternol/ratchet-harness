import { hasCommand } from "../core/index.ts";
import { editorProgram } from "./editor-program.ts";
import type { DeskRequest } from "./hitl-types.ts";
import { startProgram } from "./start-program.ts";
import { windowProgram } from "./window-program.ts";

/** Opens windows and files with what this computer has. */
export const thisComputer = (
	path: string,
): Pick<DeskRequest, "openWindow" | "openInEditor"> => {
	const computer = { platform: process.platform, has: hasCommand(path) };
	return {
		openWindow: (url) => startProgram(windowProgram(computer, url)),
		openInEditor: (file, line) =>
			startProgram(editorProgram(computer, file, line)),
	};
};
