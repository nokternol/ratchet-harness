import type { DeskRequest } from "../hitl/index.ts";

/** Where a command runs, and what it may use. */
export interface Place {
	readonly repoRoot: string;
	readonly cacheFolder: string;
	readonly lockName: string;
	readonly timeoutMs: number;
	/** The user's list of models. */
	readonly modelList: string;
	readonly env: Readonly<Record<string, string | undefined>>;
	/** Where new versions are published. Without it, starting a plan never looks. */
	readonly releases?: string;
}
/** How a command ends: 0 is good, 1 is work left to do, 2 is that it could not run. */
export interface Ending {
	readonly exitCode: 0 | 1 | 2;
	readonly text: string;
}

/** The window where the owner decides: its page, and how this computer opens it. */
export type Desk = Pick<DeskRequest, "page" | "openWindow" | "openInEditor">;
