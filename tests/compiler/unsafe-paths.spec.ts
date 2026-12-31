import { expect, it } from "vitest";
import { unsafePaths } from "../../src/compiler/unsafe-paths.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	{
		plan: "a glob outside the repo",
		slices: [aDraft({ id: "login", writes: ["src/login.ts", "../x/**"] })],
		problems: [{ kind: "UNSAFE_PATH", slice: "login", path: "../x/**" }],
	},
	{
		plan: "a test outside the repo",
		slices: [aDraft({ id: "login", oracles: ["/tests/login.spec.ts"] })],
		problems: [
			{ kind: "UNSAFE_PATH", slice: "login", path: "/tests/login.spec.ts" },
		],
	},
	{
		plan: "a test given as a pattern",
		slices: [aDraft({ id: "login", oracles: ["tests/*.spec.ts"] })],
		problems: [
			{ kind: "UNSAFE_PATH", slice: "login", path: "tests/*.spec.ts" },
		],
	},
	{
		plan: "a write glob given as a pattern",
		slices: [aDraft({ id: "login", writes: ["src/**/*.ts"] })],
		problems: [],
	},
])("names each path a slice may not use: $plan", ({ slices, problems }) => {
	expect(unsafePaths(slices)).toEqual(problems);
});
