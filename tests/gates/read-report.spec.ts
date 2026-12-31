import { expect, it } from "vitest";
import { z } from "zod";
import { readReport } from "../../src/gates/read-report.ts";

const schema = z.object({ count: z.number() });

it("gives a report that fits its schema", () => {
	expect(readReport("biome", '{ "count": 2 }', schema)).toEqual({ count: 2 });
});

it.each([
	{ text: undefined, reason: "biome: it gave no report" },
	{ text: "", reason: "biome: its report cannot be read" },
	{ text: "Killed", reason: "biome: its report cannot be read" },
	{ text: '{ "count": "2" }', reason: "biome: its report cannot be read" },
])("calls the tool broken when its report is '$text'", ({ text, reason }) => {
	expect(() => readReport("biome", text, schema)).toThrow(reason);
});
