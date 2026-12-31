import { expect, it } from "vitest";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aRepo } from "../support/a-repo.ts";

it("lets a program that prints a lot of error text finish", async () => {
	const run = await toolRunner(3_000)({
		tool: process.execPath,
		args: [
			"-e",
			'process.stderr.write("x".repeat(3_000_000)); process.stdout.write("done")',
		],
		cwd: aRepo(),
	});
	expect(run).toEqual({ exitCode: 0, stdout: "done" });
});
