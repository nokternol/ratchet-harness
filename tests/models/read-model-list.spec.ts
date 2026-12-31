import { join } from "node:path";
import { expect, it } from "vitest";
import { readModelList } from "../../src/models/read-model-list.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const home = {
	name: "home",
	via: "openai",
	url: "http://localhost:8080/v1",
	model: "small",
	starts: "T1",
};
const opus = { name: "opus", via: "claude", model: "opus", starts: "T3" };
const listOf = (text: string): string => {
	const root = aRepo();
	putFile(root, "models.json", text);
	return join(root, "models.json");
};

it("gives the models in the order they are listed", () => {
	expect(readModelList(listOf(JSON.stringify([home, opus])))).toEqual([
		{ ...home, starts: "T1_MECHANICAL" },
		{ ...opus, starts: "T3_ARCHITECTURAL" },
	]);
});

it("gives nothing when there is no file", () => {
	expect(readModelList(join(aRepo(), "models.json"))).toBeUndefined();
});

it.each([
	["is not JSON", "[{"],
	["is empty", "[]"],
	["holds a key", JSON.stringify([{ ...home, key: "hunter2" }])],
	[
		"names a grade that is not there",
		JSON.stringify([{ ...opus, starts: "T4" }]),
	],
	[
		"names a way that is not there",
		JSON.stringify([{ ...opus, via: "carrier" }]),
	],
	[
		"gives two models one name",
		JSON.stringify([opus, { ...home, name: "opus" }]),
	],
])("refuses a list that %s, by the name of its file", (_, text) => {
	const path = listOf(text);
	expect(() => readModelList(path)).toThrow(path);
});

it("says what is wrong with the list", () => {
	const path = listOf(JSON.stringify([{ ...opus, starts: "T4" }]));
	expect(() => readModelList(path)).toThrow("starts");
});

it("reads a command with an effort, or with only a grade", () => {
	const codex = { name: "luna", via: "codex", model: "luna", effort: "low" };
	const agy = { name: "agy", via: "agy" };
	const list = [codex, agy].map((entry) => ({ ...entry, starts: "T2" }));
	expect(readModelList(listOf(JSON.stringify(list)))).toEqual([
		{ ...codex, starts: "T2_INTEGRATION" },
		{ ...agy, starts: "T2_INTEGRATION" },
	]);
});
