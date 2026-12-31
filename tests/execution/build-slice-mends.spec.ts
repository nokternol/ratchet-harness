import { expect, it } from "vitest";
import { buildSlice } from "../../src/execution/build-slice.ts";
import { aBuild, FAILED, PASSED } from "../support/a-build.ts";

const verdict = (cause: object) => [JSON.stringify(cause)];
const stuckThenPassed = [FAILED("start"), FAILED("a"), FAILED("a"), PASSED];

it("shows a file that was missing", async () => {
	const { build, worked } = aBuild({
		checks: stuckThenPassed,
		triage: verdict({
			cause: "MISSING_CONTEXT",
			missing_paths: ["src/money.ts"],
			reason: "It guessed",
		}),
	});
	await buildSlice(build);
	expect(worked[2]?.work).toContain("the money code");
});

it("lets the slice write one more file", async () => {
	const { build } = aBuild({
		checks: stuckThenPassed,
		triage: verdict({
			cause: "SCOPE_TOO_NARROW",
			additional_write_globs: ["src/money.ts"],
			crosses_one_way_door: false,
			reason: "It needs both",
		}),
	});
	await buildSlice(build);
	expect(build.sandbox.write("src/money.ts", "new")).toEqual({ ok: true });
});

it("shows every failure together when they take turns", async () => {
	const { build, worked } = aBuild({
		checks: [FAILED("start"), FAILED("a"), FAILED("b"), FAILED("a"), PASSED],
	});
	await buildSlice(build);
	expect(worked[3]?.work).toMatch(
		/Failure a[\s\S]*Failure b|Failure b[\s\S]*Failure a/,
	);
});

const beyondTheFirst = () =>
	aBuild({
		checks: stuckThenPassed,
		models: ["home", "strong"],
		triage: verdict({ cause: "MODEL_CEILING", reason: "Too hard" }),
	});

it("moves to the next model when it is beyond the first", async () => {
	const { build, worked } = beyondTheFirst();
	await buildSlice(build);
	expect(worked.map(({ model }) => model)).toEqual(["home", "home", "strong"]);
});

it("hands the work so far to the next model", async () => {
	const { build, worked } = beyondTheFirst();
	await buildSlice(build);
	expect(worked[2]?.work).toContain("code from try 2");
});

it("tells the model of a file it has been given to write", async () => {
	const { build, worked } = aBuild({
		checks: stuckThenPassed,
		triage: verdict({
			cause: "SCOPE_TOO_NARROW",
			additional_write_globs: ["src/new.ts"],
			crosses_one_way_door: false,
			reason: "It needs a new file",
		}),
	});
	await buildSlice(build);
	expect(worked[2]?.work).toContain("src/new.ts");
});

it("stops when a test is wrong", async () => {
	const { build } = aBuild({
		checks: stuckThenPassed,
		models: ["home", "strong"],
		triage: verdict({
			cause: "ORACLE_DEFECT",
			oracle_path: "tests/login.spec.ts",
			contradiction: "It wants 1 and 2",
		}),
	});
	expect(await buildSlice(build)).toEqual({
		status: "STOPPED",
		reason: expect.stringContaining("It wants 1 and 2"),
	});
});

it("stops when the wider scope would reach a test", async () => {
	const { build } = aBuild({
		checks: stuckThenPassed,
		triage: verdict({
			cause: "SCOPE_TOO_NARROW",
			additional_write_globs: ["tests/other.spec.ts"],
			crosses_one_way_door: false,
			reason: "It is in the way",
		}),
	});
	expect(await buildSlice(build)).toMatchObject({ status: "STOPPED" });
});

const mayWrite = (work: string | undefined) =>
	work?.match(/may write[^#]*/)?.[0];

it("does not say that a file it is shown may be written", async () => {
	const { build, worked } = aBuild({
		checks: stuckThenPassed,
		triage: verdict({
			cause: "MISSING_CONTEXT",
			missing_paths: ["src/money.ts"],
			reason: "It guessed",
		}),
	});
	await buildSlice(build);
	expect(mayWrite(worked[2]?.work)).not.toContain("src/money.ts");
});

it("does not take the same wider scope twice for a mend", async () => {
	const wider = JSON.stringify({
		cause: "SCOPE_TOO_NARROW",
		additional_write_globs: ["src/money.ts"],
		crosses_one_way_door: false,
		reason: "It needs both",
	});
	const { build } = aBuild({
		checks: [
			FAILED("start"),
			FAILED("a"),
			FAILED("a"),
			FAILED("b"),
			FAILED("b"),
		],
		triage: [wider, wider],
	});
	expect(await buildSlice(build)).toEqual({
		status: "STOPPED",
		reason: expect.stringContaining("src/money.ts"),
	});
});

it("shows each of the failures that take turns once", async () => {
	const { build, worked } = aBuild({
		checks: [FAILED("start"), FAILED("a"), FAILED("b"), FAILED("a"), PASSED],
	});
	await buildSlice(build);
	expect(worked[3]?.work.match(/Failure a/g)).toHaveLength(1);
});

it("has the next model finish what the first ran out of tries for", async () => {
	const { build } = aBuild({
		checks: [
			FAILED("start"),
			FAILED("a", 3),
			FAILED("b", 2),
			FAILED("c", 1),
			PASSED,
		],
		models: ["home", "strong"],
		tries: 3,
	});
	expect(await buildSlice(build)).toEqual({ status: "PASSED" });
});
