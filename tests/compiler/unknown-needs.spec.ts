import { expect, it } from "vitest";
import { unknownNeeds } from "../../src/compiler/unknown-needs.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	{
		plan: "a need that no slice meets",
		slices: [
			aDraft({ id: "login" }),
			aDraft({ id: "logout", needs: ["login", "ghost"] }),
		],
		problems: [{ kind: "UNKNOWN_DEPENDENCY", slice: "logout", needs: "ghost" }],
	},
	{
		plan: "a need met by a later slice",
		slices: [
			aDraft({ id: "logout", needs: ["login"] }),
			aDraft({ id: "login" }),
		],
		problems: [],
	},
])("names each need that is not in the plan: $plan", ({ slices, problems }) => {
	expect(unknownNeeds(slices)).toEqual(problems);
});
