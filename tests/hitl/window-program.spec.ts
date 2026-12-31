import { expect, it } from "vitest";
import { windowProgram } from "../../src/hitl/window-program.ts";

const url = "http://127.0.0.1:9/secret/";
const on = (platform: NodeJS.Platform, ...commands: string[]) => ({
	platform,
	has: (command: string) => commands.includes(command),
});

it.each([
	"google-chrome",
	"chromium",
	"chromium-browser",
	"microsoft-edge",
	"brave-browser",
])("shows only the page in %s", (command) => {
	expect(windowProgram(on("linux", command), url)).toEqual({
		command,
		args: [`--app=${url}`],
	});
});

it("takes Chrome first when there are several", () => {
	const computer = on("linux", "brave-browser", "chromium", "google-chrome");
	expect(windowProgram(computer, url).command).toBe("google-chrome");
});

it.each([
	["linux", "xdg-open"],
	["darwin", "open"],
	["win32", "explorer"],
] as const)(
	"leaves it to the computer on %s when there is none",
	(platform, command) => {
		expect(windowProgram(on(platform, "firefox"), url)).toEqual({
			command,
			args: [url],
		});
	},
);
