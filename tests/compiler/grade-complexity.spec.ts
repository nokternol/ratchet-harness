import { expect, it } from "vitest";
import { gradeComplexity } from "../../src/compiler/grade-complexity.ts";
import { signals } from "../support/a-draft.ts";

it.each([
	{
		work: "one plain file with a named harm",
		given: signals({ harm_past_checks: "A customer is charged twice." }),
		grade: "T3_ARCHITECTURAL",
	},
	{
		work: "outside I/O with a named harm",
		given: signals({
			harm_past_checks: "A customer is charged twice.",
			touches_external_io: true,
		}),
		grade: "T3_ARCHITECTURAL",
	},
	{
		work: "one file with outside I/O",
		given: signals({ touches_external_io: true }),
		grade: "T2_INTEGRATION",
	},
	{
		work: "two files",
		given: signals({ estimated_file_count: 2 }),
		grade: "T2_INTEGRATION",
	},
	{ work: "one plain file", given: signals(), grade: "T1_MECHANICAL" },
])("grades $work as $grade", ({ given, grade }) => {
	expect(gradeComplexity(given)).toBe(grade);
});
