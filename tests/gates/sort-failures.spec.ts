import { expect, it } from "vitest";
import { sortFailures } from "../../src/gates/sort-failures.ts";
import { aFailure } from "../support/a-failure.ts";

it.each([
	{
		by: "file, capitals first",
		inOrder: [aFailure({ file: "B.ts" }), aFailure({ file: "a.ts" })],
	},
	{
		by: "line, as a number",
		inOrder: [aFailure({ line: 9 }), aFailure({ line: 10 })],
	},
	{
		by: "line, with none first",
		inOrder: [aFailure({ line: undefined }), aFailure({ line: 1 })],
	},
	{
		by: "code",
		inOrder: [aFailure({ code: "TS1" }), aFailure({ code: "TS2" })],
	},
	{
		by: "message",
		inOrder: [aFailure({ message: "a" }), aFailure({ message: "b" })],
	},
])("sorts by $by", ({ inOrder }) => {
	expect(sortFailures([...inOrder].reverse())).toEqual(inOrder);
});
