import type { FailureItem } from "../core/index.ts";
import { BrokenToolError } from "./broken-tool.ts";
import { buildFailurePacket } from "./failure-packet.ts";
import type { GateResult } from "./gate-types.ts";

export const gateResult = ({
	stage,
	tool,
	exitCode,
	failures,
}: {
	readonly stage: string;
	readonly tool: string;
	readonly exitCode: number;
	readonly failures: readonly FailureItem[];
}): GateResult => {
	if (failures.length === 0) {
		if (exitCode !== 0) {
			throw new BrokenToolError(
				tool,
				`exit code ${exitCode}, but it named no failure`,
			);
		}
		return { passed: true };
	}
	return { passed: false, packet: buildFailurePacket(stage, failures) };
};
