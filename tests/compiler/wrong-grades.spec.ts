import { expect, it } from "vitest";
import { wrongGrades } from "../../src/compiler/wrong-grades.ts";
import { aSlice } from "../support/a-plan.ts";

const risky = { harm_past_checks: "A customer is charged twice." };

it.each([
	{
		plan: "risky work marked as plain",
		slices: [
			aSlice({ id: "login" }),
			aSlice({ id: "pay", signals: risky, complexity: "T1_MECHANICAL" }),
		],
		problems: [
			{
				kind: "WRONG_GRADE",
				slice: "pay",
				stored: "T1_MECHANICAL",
				expected: "T3_ARCHITECTURAL",
			},
		],
	},
	{
		plan: "grades that match",
		slices: [
			aSlice({ id: "pay", signals: risky, complexity: "T3_ARCHITECTURAL" }),
		],
		problems: [],
	},
])(
	"names each grade its signals do not give: $plan",
	({ slices, problems }) => {
		expect(wrongGrades(slices)).toEqual(problems);
	},
);
