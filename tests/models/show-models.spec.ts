import { expect, it } from "vitest";
import { showModels } from "../../src/models/show-models.ts";
import { aModel } from "../support/a-model.ts";

const works = {
	name: "home",
	starts: "T1_MECHANICAL",
	client: aModel("yes"),
} as const;
const broken = {
	name: "big",
	starts: "T3_ARCHITECTURAL",
	client: {
		complete: async (): Promise<string> => {
			throw new Error("Not signed in");
		},
	},
} as const;

it("gives each model a line, in the order listed", async () => {
	const { text } = await showModels([
		broken,
		{ ...works, client: aModel("yes") },
	]);
	expect(text.split("\n")).toEqual([
		expect.stringMatching(/big.*T3/),
		expect.stringMatching(/home.*T1.*answers/),
	]);
});

it("says why a model does not answer", async () => {
	expect((await showModels([broken])).text).toContain("Not signed in");
});

it("is content when all answer", async () => {
	const { allAnswer } = await showModels([{ ...works, client: aModel("yes") }]);
	expect(allAnswer).toBe(true);
});

it("is not content when one does not", async () => {
	const { allAnswer } = await showModels([
		{ ...works, client: aModel("yes") },
		broken,
	]);
	expect(allAnswer).toBe(false);
});
