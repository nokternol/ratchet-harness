import { expect, it } from "vitest";
import { editorProgram } from "../../src/hitl/editor-program.ts";

const on = (platform: NodeJS.Platform, ...commands: string[]) => ({
	platform,
	has: (command: string) => commands.includes(command),
});

it.each([
	["zed", ["/repo/a.ts:7"], ["/repo/a.ts"]],
	["code", ["--goto", "/repo/a.ts:7"], ["/repo/a.ts"]],
	["cursor", ["--goto", "/repo/a.ts:7"], ["/repo/a.ts"]],
])("opens %s", (command, atLine, atTop) => {
	const computer = on("linux", command);
	expect([
		editorProgram(computer, "/repo/a.ts", 7),
		editorProgram(computer, "/repo/a.ts"),
	]).toEqual([
		{ command, args: atLine },
		{ command, args: atTop },
	]);
});

it("takes Zed first when there are several", () => {
	const computer = on("linux", "cursor", "code", "zed");
	expect(editorProgram(computer, "/repo/a.ts").command).toBe("zed");
});

it.each([
	["linux", "xdg-open"],
	["darwin", "open"],
	["win32", "explorer"],
] as const)(
	"leaves it to the computer on %s when there is none",
	(platform, command) => {
		expect(editorProgram(on(platform), "/repo/a.ts", 7)).toEqual({
			command,
			args: ["/repo/a.ts"],
		});
	},
);
