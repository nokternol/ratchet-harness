import { join } from "node:path";
import { expect, it } from "vitest";
import { savedResults } from "../../src/gates/saved-results.ts";
import { aFailedResult } from "../support/a-gate.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

it.each([
	{ kind: "pass", result: { passed: true as const } },
	{ kind: "failure", result: aFailedResult() },
])("gives back a saved $kind", async ({ result }) => {
	const folder = join(aRepo(), "not/made/yet");
	await savedResults(folder).put("key", result);
	expect(await savedResults(folder).get("key")).toEqual(result);
});

it("has nothing for a key it was never given", async () => {
	expect(await savedResults(aRepo()).get("other")).toBeUndefined();
});

it.each(["", "{", '{"passed":"yes"}'])(
	"has nothing when the saved text is %j",
	async (text) => {
		const folder = aRepo();
		putFile(folder, "key.json", text);
		expect(await savedResults(folder).get("key")).toBeUndefined();
	},
);
