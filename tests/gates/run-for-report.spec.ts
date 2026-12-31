import { join } from "node:path";
import { expect, it } from "vitest";
import { runForReport } from "../../src/gates/run-for-report.ts";
import { aTool } from "../support/a-gate.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const commandIn = (cwd: string) => ({ tool: "vitest", args: ["run"], cwd });

it("gives the report the tool wrote, with its exit code", async () => {
	const { runTool } = aTool({
		exitCode: 1,
		stdout: "",
		writes: { "out/r.json": "new" },
	});
	expect(await runForReport(runTool, commandIn(aRepo()), "out/r.json")).toEqual(
		{ exitCode: 1, stdout: "", report: "new" },
	);
});

it("never gives a report left by an earlier run", async () => {
	const root = aRepo();
	putFile(root, join("out", "r.json"), "old");
	expect(
		await runForReport(aTool().runTool, commandIn(root), "out/r.json"),
	).toEqual({ exitCode: 0, stdout: "", report: undefined });
});
