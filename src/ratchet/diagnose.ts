import type { FailurePacket, LlmClient } from "../core/index.ts";
import { runDiagnosticTriage } from "./diagnostic-triage.ts";
import { judgeVerdict } from "./judge-verdict.ts";
import {
	type RatchetStep,
	type SliceLimits,
	StepKind,
} from "./ratchet-types.ts";

export interface DiagnoseRequest {
	readonly model: LlmClient;
	readonly work: string;
	readonly shown: string;
	readonly failures: readonly FailurePacket[];
	readonly limits: SliceLimits;
}

export const diagnose = async (
	request: DiagnoseRequest,
): Promise<RatchetStep> => {
	const verdict = await runDiagnosticTriage(request).catch(() => undefined);
	if (verdict === undefined) {
		return {
			kind: StepKind.escalate,
			reason: "The cause could not be found",
		};
	}
	return judgeVerdict(verdict, request.limits);
};
