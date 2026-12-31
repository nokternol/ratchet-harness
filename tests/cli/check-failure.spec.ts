import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { check } from "../../src/cli/check.ts";
import { aFailedResult } from "../support/a-gate.ts";
import { aGitRepo } from "../support/a-git-repo.ts";
import { aLockName } from "../support/a-lock.ts";
import { aRepo } from "../support/a-repo.ts";

it("runs the gates once for code that fails", async () => {
	const repoRoot = aGitRepo({
		".gitignore": "ran.txt\n",
		"ratchet.config.ts": `
import { appendFileSync } from "node:fs";
import { join } from "node:path";
const run = async (root: string) => {
	appendFileSync(join(root, "ran.txt"), "x");
	return ${JSON.stringify(aFailedResult())};
};
export default () => ({ gates: { build: { stage: "build", run } } });
`,
	});
	const asked = {
		repoRoot,
		cacheFolder: aRepo(),
		lockName: aLockName(),
		timeoutMs: 10_000,
		fresh: false,
	};
	await check(asked);
	await check(asked);
	expect(readFileSync(join(repoRoot, "ran.txt"), "utf8")).toBe("x");
});
