import { expect, it } from "vitest";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aRepo } from "../support/a-repo.ts";

const node = (script: string) => ({
	tool: process.execPath,
	args: ["-e", script],
	cwd: aRepo(),
});

it("gives back what the program printed, with its exit code", async () => {
	const run = await toolRunner(10_000)(
		node('process.stdout.write("two\\nlines"); process.exitCode = 3;'),
	);
	expect(run).toEqual({ exitCode: 3, stdout: "two\nlines" });
});

it("runs the program in the folder it is given", async () => {
	const command = node(
		'process.stdout.write(require("node:fs").realpathSync("."))',
	);
	const run = await toolRunner(10_000)(command);
	expect(run.stdout.endsWith(command.cwd)).toBe(true);
});

it("keeps all of a long output", async () => {
	const run = await toolRunner(10_000)(
		node('process.stdout.write("x".repeat(3_000_000))'),
	);
	expect(run.stdout.length).toBe(3_000_000);
});

it("stops a program that has said all that is wanted", async () => {
	const { exitCode, stdout } = await toolRunner(10_000)({
		...{ tool: "yes", args: [], cwd: "/", mostOutput: 1000 },
	});
	expect([exitCode, stdout.length >= 1000]).toEqual([0, true]);
});
