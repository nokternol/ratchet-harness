import { join } from "node:path";
import { expect, it } from "vitest";
import { z } from "zod";
import { readJson } from "../../src/compiler/read-json.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const schema = z.strictObject({ name: z.string() });

it("reads a file that fits its schema", () => {
	const root = aRepo();
	putFile(root, "a.json", '{ "name": "login" }');
	expect(readJson(join(root, "a.json"), schema)).toEqual({
		ok: true,
		value: { name: "login" },
	});
});

it.each([
	{ fault: "is not JSON", text: '{ "name": ' },
	{ fault: "has the wrong shape", text: '{ "name": 1, "extra": 2 }' },
])("names a file that $fault", ({ text }) => {
	const root = aRepo();
	putFile(root, "a.json", text);
	expect(readJson(join(root, "a.json"), schema)).toEqual({
		ok: false,
		problems: [
			{
				kind: "UNREADABLE",
				where: join(root, "a.json"),
				message: expect.any(String),
			},
		],
	});
});

it("names a file that is not there", () => {
	const root = aRepo();
	expect(readJson(join(root, "a.json"), schema)).toEqual({
		ok: false,
		problems: [
			{
				kind: "UNREADABLE",
				where: join(root, "a.json"),
				message: expect.any(String),
			},
		],
	});
});
