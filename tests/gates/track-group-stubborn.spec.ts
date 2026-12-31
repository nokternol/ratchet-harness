import { expect, it } from "vitest";
import { aHarnessWithTool, untilGone } from "../support/a-harness.ts";

it("stops a tool that ignores the signal", async () => {
	const { harness, toolPid } = await aHarnessWithTool("stubborn");
	harness.kill("SIGINT");
	expect(await untilGone(toolPid)).toBe(true);
});

it("stops a program that the tool started", async () => {
	const { harness, toolPid } = await aHarnessWithTool("parent");
	harness.kill("SIGINT");
	expect(await untilGone(toolPid)).toBe(true);
});
