import { expect, it } from "vitest";
import { draftProblems } from "../../src/compiler/draft-problems.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	{
		plan: "nothing wrong",
		slices: [
			aDraft({ id: "login" }),
			aDraft({ id: "logout", needs: ["login"] }),
		],
		problems: [],
	},
	{
		plan: "one of every fault",
		slices: [
			aDraft({ id: "a", needs: ["b"], writes: ["../a.ts"] }),
			aDraft({ id: "b", needs: ["a", "ghost"], writes: ["tests/a.spec.ts"] }),
			aDraft({ id: "c" }),
			aDraft({ id: "c" }),
		],
		problems: [
			{ kind: "DUPLICATE_SLICE", slice: "c" },
			{ kind: "UNKNOWN_DEPENDENCY", slice: "b", needs: "ghost" },
			{ kind: "UNSAFE_PATH", slice: "a", path: "../a.ts" },
			{
				kind: "WRITABLE_ORACLE",
				writer: "b",
				glob: "tests/a.spec.ts",
				judged: "a",
				oracle: "tests/a.spec.ts",
			},
			{ kind: "CYCLE", path: ["a", "b", "a"] },
		],
	},
])("reports every fault together: $plan", ({ slices, problems }) => {
	expect(draftProblems(slices)).toEqual(problems);
});
