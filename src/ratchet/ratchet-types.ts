import type { z } from "zod";
import type { FailurePacket, TriageVerdictSchema } from "../core/index.ts";

export type TriageVerdict = z.infer<typeof TriageVerdictSchema>;

export const StepKind = {
	retry: "RETRY_SAME_TIER",
	patch: "PATCH_AND_RETRY_SAME_TIER",
	escalate: "ESCALATE_TIER",
	abort: "ABORT",
} as const;

export const PatchKind = {
	showFailures: "SHOW_FAILURES",
	showFiles: "SHOW_FILES",
	widenScope: "WIDEN_SCOPE",
} as const;

/** What to change in what the model is given. */
export type Patch =
	| {
			/** Every failure met so far, so that mending one does not bring back another. */
			readonly kind: typeof PatchKind.showFailures;
			readonly failures: readonly FailurePacket[];
	  }
	| {
			readonly kind: typeof PatchKind.showFiles;
			readonly paths: readonly string[];
	  }
	| {
			readonly kind: typeof PatchKind.widenScope;
			readonly paths: readonly string[];
	  };

/** What the harness does after a failed try. */
export type RatchetStep =
	| { readonly kind: typeof StepKind.retry }
	| { readonly kind: typeof StepKind.patch; readonly patch: Patch }
	| { readonly kind: typeof StepKind.escalate; readonly reason: string }
	| { readonly kind: typeof StepKind.abort; readonly reason: string };

/** The facts a verdict is judged against. */
export interface SliceLimits {
	/** What the slice may write now. */
	readonly writable: readonly string[];
	/** Every slice's tests. */
	readonly oracles: readonly string[];
	/** Files no slice may change by its own choice. */
	readonly oneWayDoors: readonly string[];
	/** The files the model has been shown. */
	readonly shown: readonly string[];
	readonly fileExists: (path: string) => boolean;
	/** Whether git ignores this file. It may hold a secret, so no model is ever shown it. */
	readonly isIgnored: (path: string) => boolean;
}

export interface RatchetRules {
	/** Failed tries allowed in each tier. */
	readonly maxIterations: number;
	/** Mends from triage allowed in each tier. */
	readonly maxTriagePatches: number;
	/** How many stronger tiers are left. */
	readonly tiersAbove: number;
	/** Finds why the model is stuck, and what to do about it. */
	readonly diagnose: (
		failures: readonly FailurePacket[],
	) => Promise<RatchetStep>;
}
