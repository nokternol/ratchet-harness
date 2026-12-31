import { expect, it } from "vitest";
import { savedResults } from "../../src/gates/saved-results.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

it.each(['{"passed":false}', '{"passed":false,"packet":{"items":[]}}'])(
	"has nothing when the saved text is %s",
	async (text) => {
		const folder = aRepo();
		putFile(folder, "key.json", text);
		expect(await savedResults(folder).get("key")).toBeUndefined();
	},
);
