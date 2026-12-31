import { expect, it } from "vitest";
import { aHarnessWithTool, untilGone } from "../support/a-harness.ts";

it("stops a tool that toolRunner started", async () => {
	const { harness, toolPid } = await aHarnessWithTool("run");
	harness.kill("SIGINT");
	expect(await untilGone(toolPid)).toBe(true);
});
