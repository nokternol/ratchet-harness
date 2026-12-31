import { expect, it } from "vitest";
import { readWords } from "../../src/compiler/read-words.ts";
import { writePlan } from "../../src/compiler/write-plan.ts";
import { aPlan } from "../support/a-plan.ts";
import { aRepo } from "../support/a-repo.ts";

it.each([
	["gives the plan's own words back as they were", "# Ask\nA page\n"],
	["gives nothing for a plan saved without its words", undefined],
])("%s", (_, words) => {
	const root = aRepo();
	const plan = aPlan();
	writePlan(root, plan, words === undefined ? {} : { words });
	expect(readWords(root, plan.plan_id)).toBe(words ?? "");
});
