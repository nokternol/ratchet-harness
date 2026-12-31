import { expect, it } from "vitest";
import { describeWork } from "../../src/execution/describe-work.ts";
import { aSlice } from "../support/a-plan.ts";

const slice = aSlice({ id: "login" });
const told = (failure?: string) =>
	describeWork({
		slice,
		writable: ["src/login.ts", "src/money.ts"],
		tests: [{ path: "tests/login.spec.ts", text: "it('logs in')" }],
		files: [{ path: "src/login.ts", text: "export const login = 1;" }],
		signatures: "// src/user.ts\nexport type User = string;",
		failure,
	});

it.each([
	["the goal", slice.alm.plain_english_deliverable],
	["what must be true", slice.alm.acceptance_criteria[0]],
	["each file it may write", "src/money.ts"],
	["where the test is", "tests/login.spec.ts"],
	["the test", "it('logs in')"],
	["the code as it is", "export const login = 1;"],
	["the types it may use", "export type User = string;"],
	["the failure", "TS2322 on line 4"],
])("says %s", (_, text) => {
	expect(told("TS2322 on line 4")).toContain(text);
});

it("puts the failure last, where it is not missed", () => {
	expect(told("TS2322 on line 4").trimEnd()).toMatch(/TS2322 on line 4$/);
});

it("does not speak of a failure before there is one", () => {
	expect(told()).not.toMatch(/fail/i);
});

it("leaves out the types when there are none", () => {
	const text = describeWork({
		slice,
		writable: ["src/login.ts"],
		tests: [],
		files: [],
		signatures: "",
	});
	expect(text).not.toMatch(/types|signatures/i);
});

it("says which files it may write", () => {
	expect(told()).toMatch(/may write[^#]*src\/login\.ts[^#]*src\/money\.ts/);
});
