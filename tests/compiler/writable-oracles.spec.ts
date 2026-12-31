import { expect, it } from "vitest";
import { writableOracles } from "../../src/compiler/writable-oracles.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	{
		plan: "a slice that could write its own test",
		slices: [
			aDraft({
				id: "login",
				writes: ["**/*.ts"],
				oracles: ["tests/login.spec.ts"],
			}),
		],
		problems: [
			{
				kind: "WRITABLE_ORACLE",
				writer: "login",
				glob: "**/*.ts",
				judged: "login",
				oracle: "tests/login.spec.ts",
			},
		],
	},
	{
		plan: "a slice that could write its own hidden test",
		slices: [
			aDraft({
				id: "login",
				writes: ["tests/*.ts"],
				oracles: ["tests/.login.spec.ts"],
			}),
		],
		problems: [
			{
				kind: "WRITABLE_ORACLE",
				writer: "login",
				glob: "tests/*.ts",
				judged: "login",
				oracle: "tests/.login.spec.ts",
			},
		],
	},
	{
		plan: "a slice that could write another slice's test",
		slices: [
			aDraft({ id: "login" }),
			aDraft({ id: "logout", writes: ["src/logout.ts", "tests/login*"] }),
		],
		problems: [
			{
				kind: "WRITABLE_ORACLE",
				writer: "logout",
				glob: "tests/login*",
				judged: "login",
				oracle: "tests/login.spec.ts",
			},
		],
	},
	{
		plan: "slices that write only their own code",
		slices: [aDraft({ id: "login" }), aDraft({ id: "logout" })],
		problems: [],
	},
])("finds each test a slice could rewrite: $plan", ({ slices, problems }) => {
	expect(writableOracles(slices)).toEqual(problems);
});
