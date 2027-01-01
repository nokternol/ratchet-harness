import type {
	Advice,
	CompiledSlice,
	ContextCurator,
	LlmClient,
} from "../core/index.ts";
import type { GateResult } from "../gates/index.ts";
import type { RatchetStep } from "../ratchet/index.ts";

export type WriteResult =
	{ readonly ok: true } | { readonly ok: false; readonly reason: string };

export type ReadResult =
	| { readonly ok: true; readonly text: string }
	| { readonly ok: false; readonly reason: string };

/** One file a slice has changed. `before` is undefined when the slice made the file. */
export interface FileChange {
	readonly path: string;
	readonly before: string | undefined;
	readonly after: string;
}

/** The only way a model's work reaches the disk. Paths are relative to the repo. */
export interface Sandbox {
	read(path: string): ReadResult;
	write(path: string, text: string): WriteResult;
	/** Writes every file or, when one may not be written, none. */
	writeAll(files: ReadonlyMap<string, string>): WriteResult;
	/** Lets the slice write these exact files too. */
	widen(paths: readonly string[]): void;
	changes(): FileChange[];
	/** Puts every file back as it was before the slice. */
	restore(): void;
}

/** What the sandbox holds a slice to. */
export interface SandboxRules {
	readonly repoRoot: string;
	readonly writable: readonly string[];
	/** Every slice's tests. */
	readonly oracles: readonly string[];
	readonly oneWayDoors: readonly string[];
}

/** What ended a try whose model never said that it was done. */
export type CutShort = "loop" | "time";

/** Whether the model handed in work that can be checked. */
export type HandIn = { readonly ended?: CutShort } & (
	| {
			readonly ok: true;
	  }
	| { readonly ok: false; readonly problem: string }
);

/** Has a model do the work through the sandbox. */
export type Executor = (request: {
	readonly model: LlmClient;
	readonly work: string;
	readonly sandbox: Sandbox;
}) => Promise<HandIn>;

export const SliceStatus = {
	passed: "PASSED",
	alreadyPassing: "ALREADY_PASSING",
	stopped: "STOPPED",
	skipped: "SKIPPED",
} as const;

export type SliceOutcome =
	| { readonly status: typeof SliceStatus.passed }
	| { readonly status: typeof SliceStatus.alreadyPassing }
	| { readonly status: typeof SliceStatus.stopped; readonly reason: string }
	| {
			readonly status: typeof SliceStatus.skipped;
			/** The slice it needs that did not pass. */
			readonly needs: string;
	  };

/** One try at a slice, as it happened. */
export interface TryRecord {
	/** Which of the models that may build the slice made it. 0 is the first. */
	readonly tier: number;
	/** The last message it was sent, which holds all that went before. */
	readonly sent: string;
	/** Every reply it gave, in order. */
	readonly replies: readonly string[];
	/** A reply of its was cut off at the model's length limit. */
	readonly wasCut?: boolean;
	/** What came of it. `unusable` is why a reply gave no work to check. `error` is a model that gave no answer, or a check that broke. */
	readonly result:
		| GateResult
		| { readonly unusable: string }
		| { readonly error: string; readonly from: "model" | "check" };
	/** Files its failure names that are in the repo, and that it was never sent. */
	readonly unseen: readonly string[];
	/** What the harness did next. Nothing, once the slice passes. */
	readonly next?: RatchetStep;
	/** Milliseconds that the model took, and that the checks took. */
	readonly took: { readonly model: number; readonly check: number };
	/** Why the harness ended the try, when the model did not. */
	readonly ended?: CutShort;
}

/** All that building one slice needs. */
export interface SliceBuild {
	readonly slice: CompiledSlice;
	/** What the plan says of the files it writes, by path. */
	readonly agreed?: ReadonlyMap<string, string>;
	readonly repoRoot: string;
	readonly sandbox: Sandbox;
	/** Every slice's tests. */
	readonly oracles: readonly string[];
	readonly oneWayDoors: readonly string[];
	/** Whether git ignores a file that is there. */
	readonly isIgnored: (path: string) => boolean;
	/** Files written by the slices it needs, so that it uses them and does not write its own. */
	readonly buildsOn: readonly string[];
	/** The models that may do it, cheapest first. */
	readonly models: readonly LlmClient[];
	/** Finds out why a model is stuck. */
	readonly triageModel: LlmClient;
	readonly maxTriagePatches: number;
	/** Told to every model that builds. */
	readonly advice?: readonly Advice[];
	readonly execute: Executor;
	readonly curator: ContextCurator;
	/** Checks the slice's work. With no changes, checks the repo as it is. */
	readonly check: (changes: readonly FileChange[]) => Promise<GateResult>;
	/** Tests added since the plan was cut, which judge it too. */
	readonly addedTests?: readonly string[];
	/** Told of each try before the next one starts. */
	readonly onTry?: (record: TryRecord) => void;
	/** Given the work of a slice that stopped, before it is taken out of the project. */
	readonly onStopped?: (work: readonly FileChange[]) => void;
}
