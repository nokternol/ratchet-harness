import {
	type FailurePacket,
	type LlmClient,
	readReply,
	TriageVerdictSchema,
} from "../core/index.ts";
import { formatMinimalFixTask } from "../gates/index.ts";
import type { TriageVerdict } from "./ratchet-types.ts";
import { TRIAGE_PROMPT } from "./triage-prompt.ts";

const MAX_ATTEMPTS = 2;

export const runDiagnosticTriage = async ({
	model,
	work,
	shown,
	failures,
}: {
	readonly model: LlmClient;
	readonly work: string;
	readonly shown: string;
	readonly failures: readonly FailurePacket[];
}): Promise<TriageVerdict | undefined> => {
	const tries = failures.map(
		(packet, i) =>
			`Try ${i + 1}:\n${formatMinimalFixTask(packet, () => undefined)}`,
	);
	const question = [`Work:\n${work}`, `Shown:\n${shown}`, ...tries].join(
		"\n\n",
	);
	let user = question;
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
		const reply = await model.complete({
			system: TRIAGE_PROMPT,
			user,
			jsonMode: true,
		});
		const reading = readReply(reply, TriageVerdictSchema);
		if (reading.ok) return reading.value;
		user = `${question}\n\nYour last reply could not be read: ${reading.problem}`;
	}
	return undefined;
};
