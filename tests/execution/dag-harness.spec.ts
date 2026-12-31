import { expect, it } from "vitest";
import { runDagHarness } from "../../src/execution/dag-harness.ts";
import type { SliceOutcome } from "../../src/execution/execution-types.ts";
import { aPlan, aSlice } from "../support/a-plan.ts";

const stopped: SliceOutcome = { status: "STOPPED", reason: "stuck" };
const plan = aPlan({
	slices: [
		aSlice({ id: "store" }),
		aSlice({ id: "login", needs: ["store"] }),
		aSlice({ id: "logout", needs: ["login"] }),
		aSlice({ id: "help" }),
	],
});
const run = async (outcomes: Readonly<Record<string, SliceOutcome>> = {}) => {
	const built: { id: string; pending: readonly string[] }[] = [];
	const told: string[] = [];
	const report = await runDagHarness({
		plan,
		build: async ({ id }, pending) => {
			built.push({ id, pending });
			return outcomes[id] ?? { status: "PASSED" };
		},
		onOutcome: (id, { status }) => told.push(`${id} ${status}`),
	});
	return { report, built, told };
};

it("builds every slice in the plan's order", async () => {
	const { built } = await run();
	expect(built.map(({ id }) => id)).toEqual(plan.execution_order);
});

it("reports on every slice in that order", async () => {
	const { report } = await run();
	expect(report.map(({ id }) => id)).toEqual(plan.execution_order);
});

it("skips what needs a stopped slice, near or far", async () => {
	const { report } = await run({ store: stopped });
	expect(report).toEqual([
		{ id: "store", outcome: stopped },
		{ id: "login", outcome: { status: "SKIPPED", needs: "store" } },
		{ id: "logout", outcome: { status: "SKIPPED", needs: "login" } },
		{ id: "help", outcome: { status: "PASSED" } },
	]);
});

it("builds on a slice that already passed", async () => {
	const { built } = await run({ store: { status: "ALREADY_PASSING" } });
	expect(built.map(({ id }) => id)).toContain("login");
});

it("names the tests of slices that are not built", async () => {
	const { built } = await run({ login: stopped });
	expect(built.map(({ pending }) => pending)).toEqual([
		["tests/login.spec.ts", "tests/logout.spec.ts", "tests/help.spec.ts"],
		["tests/logout.spec.ts", "tests/help.spec.ts"],
		["tests/login.spec.ts", "tests/logout.spec.ts"],
	]);
});

it("tells of each outcome as it comes", async () => {
	const { told } = await run({ login: stopped });
	expect(told).toEqual([
		"store PASSED",
		"login STOPPED",
		"logout SKIPPED",
		"help PASSED",
	]);
});
