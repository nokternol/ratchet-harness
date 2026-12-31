import { expect, it } from "vitest";
import { namesFile } from "../../src/planning/names-file.ts";

it.each([
	["Change src/a.ts.", true],
	["`./src/a.ts`", true],
	["Judges: src/b.ts,src/a.ts", true],
	["web/src/a.ts, then src/a.ts", true],
	["packages/web/src/a.ts", false],
	["@/src/a.ts", false],
	["../src/a.ts", false],
	["src/a.tsx", false],
	["src/a.ts.bak", false],
	["my-src/a.ts", false],
])("reads %s", (words, isNamed) => {
	expect(namesFile(words, "src/a.ts")).toBe(isNamed);
});
