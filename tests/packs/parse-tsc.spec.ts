import { expect, it } from "vitest";
import { parseTsc } from "../../src/packs/typescript/parse-tsc.ts";

const output = `src/login.ts(2,5): error TS2322: Type 'number' is not assignable to type 'string'.
tests/login.spec.ts(9,1): error TS2345: Argument is not assignable.
  Property 'id' is missing.
`;

it("gives each type error its file, line, code and whole message", () => {
	expect(parseTsc(output)).toEqual([
		{
			stage: "build",
			file: "src/login.ts",
			line: 2,
			code: "TS2322",
			message: "Type 'number' is not assignable to type 'string'.",
		},
		{
			stage: "build",
			file: "tests/login.spec.ts",
			line: 9,
			code: "TS2345",
			message: "Argument is not assignable.\n  Property 'id' is missing.",
		},
	]);
});

it("finds nothing in the output of a clean run", () => {
	expect(parseTsc("")).toEqual([]);
});
