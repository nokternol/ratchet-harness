import type { HarnessCommand, UiEvent } from "../../../src/hitl/protocol.ts";

/** One decision, as the harness sends it. */
export type ShownDecision = Extract<HarnessCommand, { type: "SET_DECISION" }>;

/** One key going down. */
export interface KeyPress {
	/** Milliseconds, by the same clock as the moment the page opened. */
	readonly at: number;
	/** The key was already down, and is repeating. */
	readonly held: boolean;
}

/** The page's line to the harness. */
export interface HarnessLink {
	send(event: UiEvent): void;
	/** Each may be called once, before anything arrives. */
	onCommand(hear: (command: HarnessCommand) => void): void;
	onLost(hear: () => void): void;
}

export interface PageSetup {
	/** The element the page fills. */
	readonly root: HTMLElement;
	readonly link: HarnessLink;
	/** The time now, in milliseconds. */
	readonly now: () => number;
	/** Shuts the window. */
	readonly close: () => void;
}

/** One file, with perhaps some lines to look at. */
export type ShownFile = Extract<HarnessCommand, { type: "OPEN_FILE" }>;

/** One file as it is, beside how it would be. */
export type ShownChange = Extract<HarnessCommand, { type: "SHOW_DIFF" }>;

/** Where a name is in the project. */
export type FoundName = Extract<HarnessCommand, { type: "SHOW_NAME" }>;

export interface NameFinder {
	/** Looks for a name, as if it had been typed. */
	look(name: string): void;
	show(found: Omit<FoundName, "type">): void;
}

/** What the owner does in a file. */
export interface InFile {
	/** They clicked a name in the code. */
	readonly onName: (name: string) => void;
	/** Whether there is now something to go back to. */
	readonly onWay: (canGoBack: boolean) => void;
	/** The file now in view, if there is one. */
	readonly onView: (path: string | undefined) => void;
}

/** A place in the repo to open in the owner's editor. */
export interface Place {
	readonly path: string;
	readonly line?: number;
}

/** The files and changes beside a decision, one tab for each path. */
export interface FileView {
	showFile(file: ShownFile): void;
	showChange(change: ShownChange): void;
	closeTab(path: string): void;
	/** Brings the marked lines back into view, after the space for them has changed. */
	reveal(): void;
	/** Shows again what the owner last left, as they left it. */
	back(): void;
	/** What is in view now, at its first marked line if it has one. */
	inView(): Place | undefined;
}
