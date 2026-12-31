import { expect, it, vi } from "vitest";
import { toolRunner } from "../../src/gates/tool-runner.ts";
import { aRepo } from "../support/a-repo.ts";

const seen = async (name: string): Promise<string> => {
	vi.stubEnv("SOME_API_KEY", "secret");
	const run = await toolRunner(10_000)({
		tool: process.execPath,
		args: ["-e", `process.stdout.write(String(process.env.${name}))`],
		cwd: aRepo(),
	});
	vi.unstubAllEnvs();
	return run.stdout;
};

it.each([
	{ name: "SOME_API_KEY", value: "undefined" },
	{ name: "PATH", value: process.env.PATH },
	{ name: "HOME", value: process.env.HOME },
	{ name: "CI", value: "1" },
])("shows the program $name as it should be", async ({ name, value }) => {
	expect(await seen(name)).toBe(value);
});
