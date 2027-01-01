import type { FailurePacket } from "../core/index.ts";
import { isStalled } from "./is-stalled.ts";
import {
	PatchKind,
	type RatchetRules,
	type RatchetStep,
	StepKind,
} from "./ratchet-types.ts";

const uniqueFailures = (
	failures: readonly FailurePacket[],
): FailurePacket[] => {
	const seen = new Set<string>();
	const unique: FailurePacket[] = [];
	for (const packet of failures) {
		if (!seen.has(packet.fingerprint)) {
			seen.add(packet.fingerprint);
			unique.push(packet);
		}
	}
	return unique;
};

export class RatchetController {
	private readonly rules: RatchetRules;
	private failures: FailurePacket[] = [];
	private shownFailures = false;
	private iterations = 0;
	private triagePatches = 0;
	private tiersLeft: number;

	constructor(rules: RatchetRules) {
		this.rules = rules;
		this.tiersLeft = rules.tiersAbove;
	}

	private resetTier(): void {
		this.failures = [];
		this.shownFailures = false;
		this.iterations = 0;
		this.triagePatches = 0;
	}

	/** Hands the work to the next tier. With none left, stops. */
	moveUp(reason: string): RatchetStep {
		if (this.tiersLeft <= 0) {
			return { kind: StepKind.abort, reason };
		}
		this.tiersLeft -= 1;
		this.resetTier();
		return { kind: StepKind.escalate, reason };
	}

	/** A reply that gave no work to check uses up a try. There is no failure in it to find the cause of. */
	afterUnusable(): RatchetStep {
		this.iterations += 1;
		return this.iterations >= this.rules.maxIterations
			? this.moveUp("It used all its tries")
			: { kind: StepKind.retry };
	}

	async afterFailure(failure: FailurePacket): Promise<RatchetStep> {
		this.iterations += 1;
		if (this.iterations >= this.rules.maxIterations) {
			return this.moveUp("It used all its tries");
		}
		this.failures.push(failure);
		if (!isStalled(this.failures)) {
			return { kind: StepKind.retry };
		}
		const distinct = uniqueFailures(this.failures);
		if (!this.shownFailures && distinct.length > 1) {
			this.shownFailures = true;
			this.failures = [];
			return {
				kind: StepKind.patch,
				patch: { kind: PatchKind.showFailures, failures: distinct },
			};
		}
		if (this.triagePatches >= this.rules.maxTriagePatches) {
			return this.moveUp("It is still stuck, and may not be mended again");
		}
		const step = await this.rules.diagnose([...this.failures]);
		if (step.kind === StepKind.patch) {
			this.triagePatches += 1;
			this.failures = [];
			return step;
		}
		if (step.kind === StepKind.escalate) {
			return this.moveUp(step.reason);
		}
		return step;
	}
}
