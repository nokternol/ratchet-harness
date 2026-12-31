import type { Program } from "./hitl-types.ts";
import { openerOn } from "./opener-on.ts";

export const windowProgram = (
	computer: {
		readonly platform: NodeJS.Platform;
		readonly has: (command: string) => boolean;
	},
	url: string,
): Program => {
	const linuxChromeCommands = [
		"google-chrome",
		"chromium",
		"chromium-browser",
		"microsoft-edge",
		"brave-browser",
	];
	const linuxChrome = linuxChromeCommands.find((cmd) => computer.has(cmd));

	if (linuxChrome) {
		return {
			command: linuxChrome,
			args: [`--app=${url}`],
		};
	}

	return {
		command: openerOn(computer.platform),
		args: [url],
	};
};
