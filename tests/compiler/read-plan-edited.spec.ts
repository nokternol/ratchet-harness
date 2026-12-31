import { expect, it } from "vitest";
import { readPlan } from "../../src/compiler/read-plan.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";
import { aRepo, putPlan } from "../support/a-repo.ts";

const login = aSlice({ id: "login" });
const logout = aSlice({ id: "logout", needs: ["login"] });

it.each([
	{
		edit: "a slice moved before its need",
		slices: [logout, login],
		problems: [{ kind: "WRONG_ORDER", order: ["logout", "login"] }],
	},
	{
		edit: "a grade raised by hand",
		slices: [{ ...login, complexity: "T3_ARCHITECTURAL" as const }],
		problems: [
			{
				kind: "WRONG_GRADE",
				slice: "login",
				stored: "T3_ARCHITECTURAL",
				expected: "T1_MECHANICAL",
			},
		],
	},
	{
		edit: "a slice let loose on its own test",
		slices: [aSlice({ id: "login", writes: ["tests/login.spec.ts"] })],
		problems: [
			{
				kind: "WRITABLE_ORACLE",
				writer: "login",
				glob: "tests/login.spec.ts",
				judged: "login",
				oracle: "tests/login.spec.ts",
			},
		],
	},
])(
	"refuses a plan edited after it was compiled: $edit",
	({ slices, problems }) => {
		const root = aRepo();
		putPlan(root, aPlan({ slices }));
		expect(readPlan(root, "accounts")).toEqual({ ok: false, problems });
	},
);
