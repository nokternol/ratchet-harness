import { expect, it } from "vitest";
import {
	aHarnessWithTool,
	isRunning,
	untilGone,
} from "../support/a-harness.ts";

it.each(["SIGINT", "SIGTERM", "SIGHUP"] as const)(
	"stops the tool when the harness gets %s",
	async (signal) => {
		const { harness, toolPid } = await aHarnessWithTool("tracked");
		harness.kill(signal);
		expect(await untilGone(toolPid)).toBe(true);
	},
);

it("still ends the harness", async () => {
	const { harness } = await aHarnessWithTool("tracked");
	const ended = new Promise((resolve) =>
		harness.on("close", (_code, signal) => resolve(signal)),
	);
	harness.kill("SIGINT");
	expect(await ended).toBe("SIGINT");
});

it("leaves alone a group it no longer tracks", async () => {
	const { harness, toolPid } = await aHarnessWithTool("let go");
	const ended = new Promise((resolve) => harness.on("close", resolve));
	harness.kill("SIGINT");
	await ended;
	expect(isRunning(toolPid)).toBe(true);
	process.kill(toolPid, "SIGKILL");
});
