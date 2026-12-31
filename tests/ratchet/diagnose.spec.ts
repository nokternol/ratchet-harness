import { expect, it } from "vitest";
import { diagnose } from "../../src/ratchet/diagnose.ts";
import { RatchetController } from "../../src/ratchet/ratchet-controller.ts";
import type { RatchetRules } from "../../src/ratchet/ratchet-types.ts";
import { aModel } from "../support/a-model.ts";
import { aPacket } from "../support/a-packet.ts";
import { rules, stepsAfter } from "../support/a-ratchet.ts";

const aRatchet = (telling: Partial<RatchetRules> = {}) =>
	new RatchetController(rules(telling));

const limits = {
	writable: ["src/login.ts"],
	oracles: ["tests/login.spec.ts"],
	oneWayDoors: ["**/package.json"],
	shown: [],
	fileExists: () => true,
	isIgnored: () => false,
};
const stalledFor = async (...replies: string[]) => {
	const ratchet = aRatchet({
		diagnose: (failures) =>
			diagnose({
				model: aModel(...replies),
				work: "Log in",
				shown: "",
				failures,
				limits,
			}),
	});
	const steps = await stepsAfter(ratchet, [aPacket("a"), aPacket("a")]);
	return steps[1];
};
const reason = "Because";

it.each([
	[
		"PATCH_AND_RETRY_SAME_TIER",
		{ cause: "MISSING_CONTEXT", missing_paths: ["src/money.ts"], reason },
	],
	[
		"PATCH_AND_RETRY_SAME_TIER",
		{
			cause: "SCOPE_TOO_NARROW",
			additional_write_globs: ["src/money.ts"],
			crosses_one_way_door: false,
			reason,
		},
	],
	[
		"ABORT",
		{
			cause: "SCOPE_TOO_NARROW",
			additional_write_globs: ["package.json"],
			crosses_one_way_door: false,
			reason,
		},
	],
	[
		"ABORT",
		{
			cause: "ORACLE_DEFECT",
			oracle_path: "tests/login.spec.ts",
			contradiction: "It wants 1 and 2",
		},
	],
	["ESCALATE_TIER", { cause: "MODEL_CEILING", reason }],
])("gives %s for %j", async (kind, verdict) => {
	expect(await stalledFor(JSON.stringify(verdict))).toMatchObject({ kind });
});

it("moves up when the cause cannot be read", async () => {
	expect(await stalledFor("no", "still no")).toEqual({
		kind: "ESCALATE_TIER",
		reason: expect.stringMatching(/cause/i),
	});
});
