import { expect, it } from "vitest";
import { describeProblem } from "../../src/compiler/describe-problem.ts";

it.each([
	[
		{ kind: "UNREADABLE", where: "slices/login.json", message: "no such file" },
		"slices/login.json could not be read: no such file",
	],
	[{ kind: "DUPLICATE_SLICE", slice: "login" }, "two slices are called login"],
	[
		{ kind: "UNKNOWN_DEPENDENCY", slice: "login", needs: "ghost" },
		"login needs ghost, which is not in the plan",
	],
	[
		{ kind: "CYCLE", path: ["login", "logout", "login"] },
		"slices need each other in a circle: login, logout, login",
	],
	[
		{ kind: "UNSAFE_PATH", slice: "login", path: "../a.ts" },
		"login names ../a.ts, which is not a safe path inside the repo",
	],
	[
		{
			kind: "WRITABLE_ORACLE",
			writer: "login",
			glob: "tests/**",
			judged: "logout",
			oracle: "tests/logout.spec.ts",
		},
		"login may write tests/**, which covers tests/logout.spec.ts, the test of logout",
	],
	[
		{ kind: "VAGUE_FILE", slice: "login", writes: ["src/*.ts", "lib/*.ts"] },
		"login must name the one file it writes, not src/*.ts, lib/*.ts",
	],
	[
		{
			kind: "WRONG_GRADE",
			slice: "login",
			stored: "T1_MECHANICAL",
			expected: "T2_INTEGRATION",
		},
		"login is graded T1_MECHANICAL, but its signals make it T2_INTEGRATION",
	],
	[
		{ kind: "WRONG_ORDER", order: ["logout", "login"] },
		"the slices cannot run in this order: logout, login",
	],
	[
		{ kind: "PLAN_EXISTS", plan_id: "accounts" },
		"there is a plan called accounts already",
	],
] as const)("for %j", (problem, words) => {
	expect(describeProblem(problem)).toBe(words);
});
