import { expect, it } from "vitest";
import { buildSlice } from "../../src/execution/build-slice.ts";
import type { GateResult } from "../../src/gates/gate-types.ts";
import { aBuild, PASSED } from "../support/a-build.ts";
import { aPacket } from "../support/a-packet.ts";

const failed = (stage: "build" | "test", count: number): GateResult => ({
	passed: false,
	packet: aPacket(`${stage}${count}`, { stage, count }),
});

/** What the second model is given, after the first has made these tries. */
const handedOver = async (
	start: GateResult,
	tries: readonly GateResult[],
	handIns: Parameters<typeof aBuild>[0]["handIns"] = [],
) => {
	const { build, worked } = aBuild({
		checks: [start, ...tries, PASSED],
		models: ["small", "large"],
		tries: tries.length + handIns.filter(({ ok }) => !ok).length,
		handIns,
	});
	await buildSlice(build);
	return worked.find(({ model }) => model === "large")?.work ?? "";
};

it.each([
	["a wreck", failed("test", 9), [failed("test", 1), failed("test", 11)], 1],
	[
		"work that no longer builds",
		failed("build", 1),
		[failed("test", 2), failed("build", 1)],
		1,
	],
	[
		"better work",
		failed("build", 1),
		[failed("test", 5), failed("test", 2)],
		2,
	],
	[
		"work as good",
		failed("build", 1),
		[failed("test", 2), failed("test", 2)],
		2,
	],
	[
		"half-done work, though nothing at all failed later",
		failed("test", 6),
		[failed("build", 3), failed("build", 2)],
		2,
	],
])(
	"gives the next model the best work after %s",
	async (_, start, tries, kept) => {
		expect(await handedOver(start, tries)).toContain(`code from try ${kept}`);
	},
);

it("starts the next model afresh when all that was done is worse than nothing", async () => {
	const work = await handedOver(failed("test", 6), [failed("test", 11)]);
	expect(work).toContain("the old code");
});

it("tells the next model what the best work failed, not what became of the last reply", async () => {
	const work = await handedOver(
		failed("test", 6),
		[failed("test", 1)],
		[{ ok: true }, { ok: false, problem: "Reply is not valid JSON" }],
	);
	expect(work).toContain("Failure test1");
	expect(work).not.toContain("not valid JSON");
});

it("lets a model go on from its own work, though it got worse", async () => {
	const { build, worked } = aBuild({
		checks: [failed("build", 9), failed("test", 1), failed("test", 4), PASSED],
	});
	await buildSlice(build);
	expect(worked[2]?.work).toContain("code from try 2");
});
