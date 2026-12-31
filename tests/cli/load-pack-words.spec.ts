import { expect, it } from "vitest";
import { loadPack } from "../../src/cli/load-pack.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

it("names the file that exports no function", async () => {
	const root = aRepo();
	putFile(root, "ratchet.config.ts", "export default {};\n");
	await expect(loadPack(root)).rejects.toThrow(
		"ratchet.config.ts must export a function by default",
	);
});

it("says why a project needs its own config", async () => {
	await expect(loadPack(aRepo())).rejects.toThrow(
		"The harness does not know this project's checks yet",
	);
});
