import { expect, it } from "vitest";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aRepo } from "../support/a-repo.ts";

const node = (script: string, input?: string) =>
	toolRunner(5_000)({
		tool: process.execPath,
		args: ["-e", script],
		cwd: aRepo(),
		...(input === undefined ? {} : { input }),
	});
const COUNT =
	'let n = 0; process.stdin.on("data", (d) => (n += d.length)).on("end", () => console.log(n));';

it("gives the program all of a long input", async () => {
	expect((await node(COUNT, "x".repeat(3_000_000))).stdout).toBe("3000000\n");
});

it("gives a program with no input an empty one", async () => {
	expect((await node(COUNT)).stdout).toBe("0\n");
});

it("lets a program end without reading its input", async () => {
	expect(await node('console.log("done")', "x".repeat(3_000_000))).toEqual({
		exitCode: 0,
		stdout: "done\n",
	});
});
