import type { Program } from "./hitl-types.ts";
import { openerOn } from "./opener-on.ts";

export const editorProgram = (
	computer: {
		readonly platform: NodeJS.Platform;
		readonly has: (command: string) => boolean;
	},
	file: string,
	line?: number,
): Program => {
	const candidates = ["zed", "code", "cursor"];
	const chosen = candidates.find((c) => computer.has(c));

	if (chosen) {
		const target = line !== undefined ? `${file}:${line}` : file;
		const args =
			line !== undefined && chosen !== "zed" ? ["--goto", target] : [target];
		return { command: chosen, args };
	}

	return { command: openerOn(computer.platform), args: [file] };
};
