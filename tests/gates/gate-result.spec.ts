import { expect, it } from "vitest";
import { buildFailurePacket } from "../../src/gates/failure-packet.ts";
import { gateResult } from "../../src/gates/gate-result.ts";
import { aFailure } from "../support/a-failure.ts";

const checked = { stage: "build" as const, tool: "tsc" };

it("passes a clean run", () => {
	expect(gateResult({ ...checked, exitCode: 0, failures: [] })).toEqual({
		passed: true,
	});
});

it.each([0, 2])(
	"fails when there are failures, with exit code %s",
	(exitCode) => {
		const failures = [aFailure()];
		expect(gateResult({ ...checked, exitCode, failures })).toEqual({
			passed: false,
			packet: buildFailurePacket("build", failures),
		});
	},
);

it("calls the tool broken when it fails but names no failure", () => {
	expect(() => gateResult({ ...checked, exitCode: 2, failures: [] })).toThrow(
		"tsc: exit code 2, but it named no failure",
	);
});
