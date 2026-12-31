import type { HarnessLink } from "../../packages/presenter/src/page-types.ts";
import { startPage } from "../../packages/presenter/src/start-page.ts";
import type { HarnessCommand, UiEvent } from "../../src/hitl/protocol.ts";
import { aWindowBody } from "./a-decision.ts";

export { aDecision } from "./a-decision.ts";

interface Modifiers {
	readonly ctrlKey?: boolean;
	readonly altKey?: boolean;
	readonly metaKey?: boolean;
	readonly repeat?: boolean;
	readonly shiftKey?: boolean;
	readonly isComposing?: boolean;
}

/** What the owner can do to whatever is shown, and see of it. */
export interface Hands {
	/** Puts text in the text area. */
	types(text: string): void;
	/** A key goes down where the focus is. False when the page stopped its usual work. */
	presses(key: string, how?: Modifiers): boolean;
	/** Clicks the button with this text. */
	clicks(name: string): void;
	/** Whether the cursor is in the reply box. */
	isReplying(): boolean;
	/** What the text area holds, or nothing when there is none. */
	typed(): string;
}

export interface Page extends Hands {
	/** The harness says this. */
	hears(command: HarnessCommand): void;
	/** The line to the harness drops. */
	loses(): void;
	/** Moves the clock on. */
	waits(ms: number): void;
	/** Whether the reading part is long enough to show the end of the question. */
	showsQuestionEnd(isShown: boolean): void;
	/** All that the page shows. */
	text(): string;
	/** What the harness was told. */
	readonly sent: UiEvent[];
	isShut(): boolean;
}

export const handsOn = ({ body }: ReturnType<typeof aWindowBody>): Hands => ({
	types: (text) => {
		const area = body.querySelector("textarea");
		if (!area) throw new Error("There is no text area");
		area.value = text;
		const { defaultView } = body.ownerDocument;
		if (defaultView) area.dispatchEvent(new defaultView.Event("input"));
	},
	presses: (key, how = {}) => {
		const { activeElement, defaultView } = body.ownerDocument;
		if (!defaultView) throw new Error("The page is in no window");
		return (activeElement ?? body).dispatchEvent(
			new defaultView.KeyboardEvent("keydown", {
				key,
				bubbles: true,
				cancelable: true,
				...how,
			}),
		);
	},
	clicks: (name) => {
		const button = [...body.querySelectorAll("button")].find(
			(one) => one.textContent?.trim() === name,
		);
		if (!button) throw new Error(`There is no button named ${name}`);
		button.click();
	},
	isReplying: () => body.ownerDocument.activeElement?.tagName === "TEXTAREA",
	typed: () => body.querySelector("textarea")?.value ?? "",
});

/** A running page, with a fake link and a clock at 0. */
export const aPage = (): Page => {
	const shown = aWindowBody();
	const { body } = shown;
	const root = body.ownerDocument.createElement("main");
	body.append(root);
	const sent: UiEvent[] = [];
	let time = 0;
	let shut = false;
	let hear: ((command: HarnessCommand) => void) | undefined;
	let lost: (() => void) | undefined;
	const link: HarnessLink = {
		send: (event) => {
			sent.push(event);
		},
		onCommand: (given) => {
			hear = given;
		},
		onLost: (given) => {
			lost = given;
		},
	};
	startPage({
		root,
		link,
		now: () => time,
		close: () => {
			shut = true;
		},
	});
	return {
		...handsOn(shown),
		sent,
		hears: (command) => {
			if (!hear) throw new Error("The page is not listening to the harness");
			hear(command);
		},
		loses: () => {
			if (!lost) throw new Error("The page is not watching its line");
			lost();
		},
		waits: (ms) => {
			time += ms;
		},
		showsQuestionEnd: (isShown) => {
			const reading = body.querySelector(".reading");
			if (!reading) throw new Error("There is no reading part");
			/** Every other element ends at 0 here, as nothing is laid out. */
			const bottom = isShown ? 0 : -100;
			const sized = reading.getBoundingClientRect();
			reading.getBoundingClientRect = () => ({ ...sized, bottom }) as DOMRect;
		},
		text: () => body.textContent ?? "",
		isShut: () => shut,
	};
};
