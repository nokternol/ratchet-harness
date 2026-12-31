import type { WebSocket } from "ws";
import type { FoundLine } from "../gates/index.ts";
import type { HarnessCommand } from "./protocol.ts";

/** What the owner did with one decision. Only "approve" is approval. */
export type Decision =
	| { readonly action: "approve" }
	/** They have a question, or something to say. */
	| { readonly action: "reply"; readonly text: string }
	/** Another decision took its place before they answered. */
	| { readonly action: "replaced" }
	/** The window went away with no answer. */
	| { readonly action: "closed" };

/** A program to start, and what to pass it. */
export interface Program {
	readonly command: string;
	readonly args: readonly string[];
}

/** The page, served to one window on this computer only. */
export interface PageServer {
	/** The page's address, which holds a secret made for this server. */
	readonly url: string;
	close(): Promise<void>;
}

export interface PageRequest {
	/** The whole page, as HTML. */
	readonly page: string;
	/** Called once, with the one window that connects. */
	readonly onWindow: (window: WebSocket) => void;
}

/** What can be shown beside a decision. */
export type Shown = Extract<
	HarnessCommand,
	{ type: "OPEN_FILE" | "SHOW_DIFF" | "CLOSE_TAB" | "PROGRESS" }
>;
export type ShownDecision = Omit<
	Extract<HarnessCommand, { type: "SET_DECISION" }>,
	"type" | "id"
>;

export interface DeskRequest {
	readonly repoRoot: string;
	readonly page: string;
	readonly files: readonly string[];
	readonly openWindow: (url: string) => Promise<void>;
	/** Opens a file, by its full path, in the owner's editor. */
	readonly openInEditor: (file: string, line?: number) => Promise<void>;
	/** Every line that holds this name. */
	readonly find?: (name: string) => Promise<readonly FoundLine[]>;
	/** How long the window may take to appear. */
	readonly appearsWithinMs?: number;
}

/** One window, which stays open while whoever drives it shows files and asks for decisions. */
export interface OpenDesk {
	show(command: Shown): void;
	/** Asks for one decision, in place of any that is waiting. */
	decide(decision: ShownDecision): Promise<Decision>;
	/** The title of the decision that has no answer yet. */
	waitingFor(): string | undefined;
	/** Takes the waiting decision out of their hands, and tells them why. */
	withdraw(why: string): void;
	shut(): Promise<void>;
	/** Ends once the window has gone, whoever closed it. */
	readonly gone: Promise<void>;
}
