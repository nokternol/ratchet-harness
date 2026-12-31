import { chmodSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { expect, it, vi } from "vitest";
import { makeModel } from "../../src/models/make-model.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

it.each(["claude", "codex", "agy"] as const)(
	"reaches %s by its own command",
	async (via) => {
		const folder = aRepo();
		putFile(folder, via, `#!/usr/bin/env node\nconsole.log("I am ${via}");\n`);
		chmodSync(join(folder, via), 0o755);
		const node = dirname(process.execPath);
		vi.stubEnv("PATH", [folder, node, "/usr/bin", "/bin"].join(delimiter));
		const model = makeModel(
			{ via, name: "mine", starts: "T3_ARCHITECTURAL" },
			{ env: {}, timeoutMs: 5_000 },
		);
		const asking = model.complete({ system: "", user: "" });
		await expect(asking).rejects.toThrow(`I am ${via}`);
	},
);
