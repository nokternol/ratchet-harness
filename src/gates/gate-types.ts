import type { GateAdapter, LanguagePack } from "../core/index.ts";

/** A pass, or the failures to mend. */
export type GateResult = Awaited<ReturnType<GateAdapter["run"]>>;

export type ToolCommand = {
	/** The program's path. */
	readonly tool: string;
	readonly args: readonly string[];
	readonly cwd: string;
	/** What the program reads from its standard input. */
	readonly input?: string;
	/** Adds what it prints as errors to its output. */
	readonly withErrors?: boolean;
	/** The most output wanted, in characters. The program is stopped once it has given this much. */
	readonly mostOutput?: number;
	/** Set for it, besides the few that every tool is given. */
	readonly env?: Readonly<Record<string, string>>;
};

/** What a tool that ran to its end gave back. */
export type ToolRun = { readonly exitCode: number; readonly stdout: string };

/** Runs a program to its end. Throws BrokenToolError when it cannot. */
export type RunTool = (command: ToolCommand) => Promise<ToolRun>;

/** What one check covers: the slice's changed files while retrying, everything before it passes. */
export type GateScope =
	| { readonly kind: "changed"; readonly files: readonly string[] }
	| { readonly kind: "all" };

/** All that the harness tells a pack for one check. It names no tool and no language. */
export type GateSetup = {
	readonly runTool: RunTool;
	readonly scope: GateScope;
	/** Tests of slices not built yet. Their failures say nothing about this slice. */
	readonly pendingOracles: readonly string[];
	/** The lines the slice changed, each as `src/a.ts:4-6`. */
	readonly changedLines: readonly string[];
	/** The lowest mutation score that passes, from 0 to 100. */
	readonly mutationThreshold?: number | undefined;
};

/**
 * Makes the pack for one check. This is the seam: a project gives its own to use other tools or another language.
 * To replace one gate and keep the rest: `(setup) => ({ ...pack(setup), gates: { ...pack(setup).gates, lint: mine } })`.
 */
export type PackFor = (setup: GateSetup) => LanguagePack;

/** The part of a pack that checking needs. */
export type GatesFor = (
	setup: GateSetup,
) => Pick<LanguagePack, "gates" | "notUsed" | "checks">;

/** Results of earlier checks, each under the key of the project's state. */
export type SavedResults = {
	readonly get: (key: string) => Promise<GateResult | undefined>;
	readonly put: (key: string, result: GateResult) => Promise<void>;
};
