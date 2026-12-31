import { expect, it } from "vitest";
import { buildSlice } from "../../src/execution/build-slice.ts";
import { aBuild, FAILED, PASSED } from "../support/a-build.ts";

it("passes once the check does", async () => {
	const { build } = aBuild({ checks: [FAILED("a"), PASSED] });
	expect(await buildSlice(build)).toEqual({ status: "PASSED" });
});

it("asks no model when the check already passes", async () => {
	const { build, worked } = aBuild({ checks: [PASSED] });
	await buildSlice(build);
	expect(worked).toEqual([]);
});

it("says that the check already passes", async () => {
	const { build } = aBuild({ checks: [PASSED] });
	expect(await buildSlice(build)).toEqual({ status: "ALREADY_PASSING" });
});

it("shows the test and the code before the first try", async () => {
	const { build, worked } = aBuild({ checks: [FAILED("a"), PASSED] });
	await buildSlice(build);
	expect(worked[0]?.work).toMatch(
		/the login test[\s\S]*the old code|the old code[\s\S]*the login test/,
	);
});

it("shows the types of what the files import", async () => {
	const { build, worked } = aBuild({ checks: [FAILED("a"), PASSED] });
	await buildSlice(build);
	expect(worked[0]?.work).toContain(
		"types for src/login.ts tests/login.spec.ts",
	);
});

it("shows the newest failure on the next try", async () => {
	const { build, worked } = aBuild({
		checks: [FAILED("a"), FAILED("b"), PASSED],
	});
	await buildSlice(build);
	expect(worked[1]?.work).toContain("Failure b");
});

it("shows the code as the last try left it", async () => {
	const { build, worked } = aBuild({
		checks: [FAILED("a"), FAILED("b"), PASSED],
	});
	await buildSlice(build);
	expect(worked[1]?.work).toContain("code from try 1");
});

it("tells the model what was wrong with work it could not hand in", async () => {
	const { build, worked } = aBuild({
		checks: [FAILED("a"), PASSED],
		handIns: [{ ok: false, problem: "Reply is not valid JSON" }, { ok: true }],
	});
	await buildSlice(build);
	expect(worked[1]?.work).toContain("Reply is not valid JSON");
});

it("stops when the only model runs out of tries", async () => {
	const { build } = aBuild({
		checks: [FAILED("start"), FAILED("a", 3), FAILED("b", 2)],
		tries: 2,
	});
	expect(await buildSlice(build)).toEqual({
		status: "STOPPED",
		reason: expect.stringMatching(/tries/),
	});
});

it("stops with the reason when something breaks", async () => {
	const { build } = aBuild({ checks: [FAILED("a")] });
	expect(await buildSlice(build)).toEqual({
		status: "STOPPED",
		reason: expect.stringMatching(/no more checks/),
	});
});

it.each([
	["runs out of tries", [FAILED("start"), FAILED("a")]],
	["breaks", [FAILED("start")]],
])("puts the files back when it %s", async (_, checks) => {
	const { build } = aBuild({ checks, tries: 1 });
	await buildSlice(build);
	expect(build.sandbox.changes()).toEqual([]);
});

it("limits how much of the types it shows", async () => {
	const { build, worked } = aBuild({ checks: [FAILED("a"), PASSED] });
	await buildSlice(build);
	expect(worked[0]?.work).toContain("at most 12000 characters");
});

it("shows the builder the tests added since the plan was cut", async () => {
	const { build, worked } = aBuild({ checks: [FAILED("a"), PASSED] });
	build.sandbox.widen(["src/login.gaps.spec.ts"]);
	build.sandbox.write("src/login.gaps.spec.ts", "the added test");
	await buildSlice({ ...build, addedTests: ["src/login.gaps.spec.ts"] });
	expect(worked[0]?.work).toContain("Test: src/login.gaps.spec.ts");
});
