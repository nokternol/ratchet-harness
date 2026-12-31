import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { startProgram } from "../../src/hitl/start-program.ts";
import { aRepo } from "../support/a-repo.ts";

it("passes on what it is given", async () => {
	const file = join(aRepo(), "made here; not a command");
	await startProgram({ command: "touch", args: [file] });
	await vi.waitFor(() => expect(existsSync(file)).toBe(true));
});

it("does not wait for the program to end", async () => {
	const started = Date.now();
	await startProgram({ command: "sleep", args: ["3"] });
	expect(Date.now() - started).toBeLessThan(2_000);
});

it("fails by name when there is no such program", async () => {
	await expect(
		startProgram({ command: "no-such-program", args: [] }),
	).rejects.toThrow("no-such-program");
});

it("lets the harness end while the program still runs", () => {
	const module = join(import.meta.dirname, "../../src/hitl/start-program.ts");
	const script = `
		const { startProgram } = await import(${JSON.stringify(module)});
		await startProgram({ command: "sleep", args: ["6"] });
	`;
	const run = () =>
		execFileSync(process.execPath, ["--input-type=module", "-e", script], {
			timeout: 4_000,
		});
	expect(run).not.toThrow();
});
