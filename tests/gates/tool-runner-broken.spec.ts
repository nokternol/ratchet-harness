import { expect, it, vi } from "vitest";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aRepo } from "../support/a-repo.ts";

const node = (script: string) => ({
	tool: process.execPath,
	args: ["-e", script],
	cwd: aRepo(),
});

it("calls a program that is not there broken", async () => {
	const command = { tool: "/no/such/tool", args: [], cwd: aRepo() };
	await expect(toolRunner(10_000)(command)).rejects.toThrow(
		"/no/such/tool: it could not start",
	);
});

it("stops a program that runs for too long", async () => {
	await expect(
		toolRunner(200)(node("setInterval(() => {}, 1000)")),
	).rejects.toThrow("it was stopped after 200 ms");
});

it("calls a program that was killed broken", async () => {
	await expect(
		toolRunner(10_000)(node('process.kill(process.pid, "SIGTERM")')),
	).rejects.toThrow("it was ended by SIGTERM");
});

it("stops a program that ignores a polite request to end", async () => {
	const stubborn = node(
		'process.on("SIGTERM", () => {}); setTimeout(() => process.exit(), 4000)',
	);
	const started = performance.now();
	await toolRunner(500)(stubborn).catch(() => undefined);
	expect(performance.now() - started).toBeLessThan(3_000);
});

it.each([
	{ ending: "finished", tool: process.execPath },
	{ ending: "never started", tool: "/no/such/tool" },
])(
	"leaves no time limit waiting for a program that $ending",
	async ({ tool }) => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		try {
			await toolRunner(10_000)({ ...node(""), tool }).catch(() => undefined);
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	},
);
