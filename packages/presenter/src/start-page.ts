import { askBox } from "./ask-box.ts";
import { fileTree } from "./file-tree.ts";
import { fileView } from "./file-view.ts";
import { nameFinder } from "./name-finder.ts";
import type { FileView, PageSetup } from "./page-types.ts";
import { quietGate } from "./quiet-gate.ts";
import { showDecision } from "./show-decision.ts";

const LOST_MESSAGE =
	"The harness has stopped. Nothing was approved. You can close this window.";

const noModifier = (event: KeyboardEvent): boolean =>
	!event.ctrlKey && !event.altKey && !event.metaKey;

/** The key goes into a box, so it is no command. */
const isTyping = ({ target }: KeyboardEvent): boolean =>
	(target as Element | null)?.tagName === "INPUT";

const isModifierKey = (key: string): boolean =>
	key === "Shift" || key === "Control" || key === "Alt" || key === "Meta";

export const startPage = ({ root, link, now, close }: PageSetup): void => {
	const doc = root.ownerDocument;
	const sidePane = doc.createElement("nav");
	const findPane = doc.createElement("div");
	findPane.className = "finder";
	const treePane = doc.createElement("div");
	sidePane.append(findPane, treePane);
	const filesPane = doc.createElement("section");
	filesPane.className = "files";
	const viewPane = doc.createElement("div");
	const decisionPane = doc.createElement("section");
	decisionPane.className = "decision";
	const openEditorButton = doc.createElement("button");
	openEditorButton.type = "button";
	openEditorButton.textContent = "Open editor";
	openEditorButton.setAttribute("aria-keyshortcuts", "o");
	const backButton = doc.createElement("button");
	backButton.type = "button";
	backButton.textContent = "Back";
	backButton.hidden = true;
	const buttons = doc.createElement("p");
	buttons.append(backButton, openEditorButton);
	filesPane.append(buttons, viewPane);
	root.append(sidePane, filesPane, decisionPane);

	const names = nameFinder(findPane, {
		find: (name) => link.send({ type: "FIND_NAME", name }),
		open: (path, line) => link.send({ type: "REQUEST_FILE", path, line }),
	});

	let viewer: FileView | undefined;
	const ensureViewer = (): FileView => {
		viewer ??= fileView(viewPane, {
			onName: names.look,
			onWay: (canGoBack) => {
				backButton.hidden = !canGoBack;
			},
		});
		return viewer;
	};

	/** Kept apart, so that the key that presses the button does not stop its click. */
	let keys: ReturnType<typeof quietGate> | undefined;
	let clicks: ReturnType<typeof quietGate> | undefined;
	/** The decision that is shown and has no answer yet. */
	let waiting: number | undefined;
	/** Takes the question box away, while it is open. */
	let endAsking: (() => string) | undefined;

	const resetGates = (): void => {
		keys = quietGate(now());
		clicks = quietGate(now());
	};

	/** Says that the answer has gone, where the buttons were. */
	const answered = (words: string): void => {
		waiting = undefined;
		for (const button of decisionPane.querySelectorAll("button"))
			button.remove();
		const note = doc.createElement("p");
		note.setAttribute("role", "status");
		note.textContent = words;
		decisionPane.append(note);
	};

	/** Their agent has the answer from elsewhere. What they were typing here is kept in view. */
	const withdraw = (why: string): void => {
		if (waiting === undefined) return;
		const unsent = endAsking?.().trim();
		endAsking = undefined;
		answered(unsent ? `${why} You had not sent: ${unsent}` : why);
	};

	const agree = (): void => {
		if (waiting === undefined || endAsking) return;
		link.send({ type: "DECIDE", id: waiting, action: "approve" });
		answered("Agreed.");
	};

	const openInEditor = (): void => {
		if (endAsking) return;
		const place = viewer?.inView();
		if (!place) return;
		link.send(
			place.line === undefined
				? { type: "OPEN_IN_EDITOR", path: place.path }
				: { type: "OPEN_IN_EDITOR", path: place.path, line: place.line },
		);
	};

	const openAsk = (): void => {
		if (waiting === undefined || endAsking) return;
		const id = waiting;
		endAsking = askBox(decisionPane, {
			send: (text) => {
				endAsking = undefined;
				link.send({ type: "DECIDE", id, action: "reply", text });
				answered(
					"Sent to your agent. If nothing happens here, tell it to carry on.",
				);
			},
			cancel: () => {
				endAsking = undefined;
				resetGates();
			},
		});
	};

	const onClick =
		(action: () => void): (() => void) =>
		() => {
			if (clicks?.({ at: now(), held: false })) action();
		};

	openEditorButton.addEventListener("click", openInEditor);
	backButton.addEventListener("click", () => viewer?.back());

	link.onCommand((command) => {
		if (command.type === "SHUTDOWN") {
			close();
			return;
		}
		if (command.type === "SET_TREE") {
			fileTree(treePane, command, (path) =>
				link.send({ type: "REQUEST_FILE", path }),
			);
			return;
		}
		if (command.type === "OPEN_FILE") {
			ensureViewer().showFile(command);
			return;
		}
		if (command.type === "SHOW_DIFF") {
			ensureViewer().showChange(command);
			return;
		}
		if (command.type === "CLOSE_TAB") {
			viewer?.closeTab(command.path);
			return;
		}
		if (command.type === "SHOW_NAME") {
			names.show(command);
			return;
		}
		if (command.type === "WITHDRAW") {
			withdraw(command.text);
			return;
		}
		showDecision(decisionPane, command);
		/** The decision takes some of the room that the file had. */
		viewer?.reveal();
		resetGates();
		waiting = command.id;
		endAsking = undefined;
		const [agreeButton, replyButton] = decisionPane.querySelectorAll("button");
		agreeButton?.addEventListener("click", onClick(agree));
		replyButton?.addEventListener("click", onClick(openAsk));
	});

	link.onLost(() => {
		if (waiting === undefined) return;
		waiting = undefined;
		const unsent = endAsking?.().trim();
		endAsking = undefined;
		root.textContent = unsent
			? `${LOST_MESSAGE} Your reply was not sent: ${unsent}`
			: LOST_MESSAGE;
	});

	doc.addEventListener("keydown", (event) => {
		if (endAsking || event.defaultPrevented || isModifierKey(event.key)) return;
		// Every key counts towards the wait, whatever it does.
		const deliberate = keys?.({ at: now(), held: event.repeat });
		if (!deliberate || !noModifier(event) || isTyping(event)) return;
		const key = event.key.toLowerCase();
		// No key agrees: a reply typed before its box is open would do so by its first "a".
		if (key === "o") openInEditor();
		else if (key === "r") {
			event.preventDefault();
			openAsk();
		}
	});
};
