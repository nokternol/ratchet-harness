import { expect, it } from "vitest";
import {
	aHarnessWithTool,
	untilEnded,
	untilGone,
} from "../support/a-harness.ts";

it("ends by the signal it was sent", async () => {
	const { harness, toolPid } = await aHarnessWithTool("tracked");
	process.kill(toolPid, "SIGKILL");
	await untilGone(toolPid);
	const ended = untilEnded(harness);
	harness.kill("SIGINT");
	expect(await ended).toBe("SIGINT");
});
