import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aRepo } from "../support/a-repo.ts";

const PARENT = `
const { spawn } = require("node:child_process");
const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], { stdio: "inherit" });
require("node:fs").writeFileSync("child.txt", String(child.pid));
setInterval(() => {}, 1000);
`;
const run = (cwd: string) =>
	toolRunner(500)({ tool: process.execPath, args: ["-e", PARENT], cwd });

const isRunning = (pid: number): boolean => {
	try {
		return process.kill(pid, 0);
	} catch {
		return false;
	}
};

it("is not held up by a program that the stopped one started", async () => {
	await expect(run(aRepo())).rejects.toThrow("it was stopped after 500 ms");
});

it("leaves nothing running", async () => {
	const cwd = aRepo();
	await run(cwd).catch(() => undefined);
	const child = Number(readFileSync(join(cwd, "child.txt"), "utf8"));
	await vi.waitUntil(() => !isRunning(child), { timeout: 2_000 });
	expect(isRunning(child)).toBe(false);
});
