import { expect, it } from "vitest";
import { namesIn } from "../../src/execution/names-in.ts";

it("reads the names in code marks, not the words around them", () => {
	expect(
		namesIn(["It is `total = (text: string): Money[]` for Users"], []),
	).toEqual(["total", "text", "string", "Money"]);
});

it("reads the names that a failure quotes", () => {
	expect(
		namesIn([], ["Cannot find name 'RunTool'. Did you mean that?"]),
	).toEqual(["RunTool"]);
});
