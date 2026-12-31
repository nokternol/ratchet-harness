import { expect, it } from "vitest";
import type { LlmClient, TestRun } from "../../src/core/index.ts";
import { testWriter } from "../../src/test-writer/index.ts";
import { aModel } from "../support/a-model.ts";
import { aSlice } from "../support/a-plan.ts";
import { aRepo } from "../support/a-repo.ts";

const GOOD = JSON.stringify({
	content:
		'import { login } from "../src/login.ts";\nit("works", () => expect(login()).toBe(true));',
});
const silent: LlmClient = {
	complete: async () => {
		throw new Error("it is offline");
	},
};
const writing = (...models: LlmClient[]) => writingWith("failed", models);
const writingWith = (state: TestRun["state"], models: readonly LlmClient[]) =>
	testWriter({
		list: {
			contracts: new Map(),
			language: "",
			files: new Map([
				[
					"tests/login.spec.ts",
					{
						judges: ["src/login.ts"],
						tests: [
							{
								name: "works",
								entry: "",
								assertion: "expect(login()).toBe(true)",
								passesAlready: false,
							},
						],
					},
				],
			]),
		},
		models,
		repoRoot: aRepo(),
		repoFiles: async () => [],
		check: async () => ({ passed: true }),
		runTests: async () => [{ name: "works", state }],
	})(aSlice({ id: "login" }));

it.each([
	["cannot write the file", aModel("no", "no", "no")],
	["does not answer", silent],
])("hands on to the next model when one %s", async (_, first) => {
	expect(await writing(first, aModel(GOOD))).toEqual({ ok: true });
});

it("says why when no model can", async () => {
	expect(await writing(silent)).toEqual({
		ok: false,
		problem: expect.stringContaining("it is offline"),
	});
});

it("asks no second model when a faithful test passes too soon, twice", async () => {
	const second = aModel(GOOD);
	const written = await writingWith("passed", [aModel(GOOD, GOOD), second]);
	expect({ written, asked: second.asked.length }).toEqual({
		written: {
			ok: false,
			problem: expect.stringContaining("Passes already"),
			isPlans: true,
		},
		asked: 0,
	});
});
