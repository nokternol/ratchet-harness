import { chmodSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import { thisComputer } from "../../src/hitl/this-computer.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

/** A computer whose only program is this one, which notes what it is told. */
const having = (program: string) => {
	const folder = aRepo();
	putFile(folder, program, `#!/bin/sh\necho "$@" > "${folder}/heard"\n`);
	chmodSync(join(folder, program), 0o755);
	vi.stubEnv("PATH", folder);
	onTestFinished(() => {
		vi.unstubAllEnvs();
	});
	return {
		computer: thisComputer(folder),
		heard: (words: string) =>
			vi.waitFor(() =>
				expect(readFileSync(join(folder, "heard"), "utf8")).toBe(`${words}\n`),
			),
	};
};

it("opens a window in the browser it has", async () => {
	const { computer, heard } = having("chromium");
	await computer.openWindow("http://127.0.0.1:9/secret/");
	await heard("--app=http://127.0.0.1:9/secret/");
});

it("opens a file in the editor it has", async () => {
	const { computer, heard } = having("zed");
	await computer.openInEditor("/repo/a.ts", 7);
	await heard("/repo/a.ts:7");
});
