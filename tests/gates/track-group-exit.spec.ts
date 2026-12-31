import { expect, it } from "vitest";
import { aHarnessWithTool, untilGone } from "../support/a-harness.ts";

it("stops the tool when the harness exits", async () => {
	const { toolPid } = await aHarnessWithTool("exits");
	expect(await untilGone(toolPid)).toBe(true);
});
