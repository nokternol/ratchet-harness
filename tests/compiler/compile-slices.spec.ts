import { expect, it } from "vitest";
import { compileSlices } from "../../src/compiler/compile-slices.ts";
import { aDraft } from "../support/a-draft.ts";
import { aSlice } from "../support/a-plan.ts";

const login = { id: "login", signals: { estimated_file_count: 2 } };
const logout = { id: "logout", needs: ["login"] };

it.each([
	{
		plan: "good drafts, written backwards",
		drafts: [aDraft(logout), aDraft(login)],
		result: {
			ok: true,
			value: {
				execution_order: ["login", "logout"],
				slices: [
					aSlice(logout),
					aSlice({ ...login, complexity: "T2_INTEGRATION" }),
				],
			},
		},
	},
	{
		plan: "a need that is not there",
		drafts: [aDraft({ id: "login", needs: ["ghost"] })],
		result: {
			ok: false,
			problems: [
				{ kind: "UNKNOWN_DEPENDENCY", slice: "login", needs: "ghost" },
			],
		},
	},
	{
		plan: "a draft that brings its own grade",
		drafts: [{ ...aDraft({ id: "login" }), complexity: "T1_MECHANICAL" }],
		result: {
			ok: false,
			problems: [
				{ kind: "UNREADABLE", where: "0", message: expect.any(String) },
			],
		},
	},
	{
		plan: "no drafts",
		drafts: [],
		result: {
			ok: false,
			problems: [
				{ kind: "UNREADABLE", where: "", message: expect.any(String) },
			],
		},
	},
])("gives a graded plan or every problem: $plan", ({ drafts, result }) => {
	expect(compileSlices(drafts)).toEqual(result);
});
