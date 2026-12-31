import { decisionPane } from "./decision-pane.ts";
import { type FileTree, fileTree } from "./file-tree.ts";
import { fileView } from "./file-view.ts";
import { nameFinder } from "./name-finder.ts";
import type { FileView, PageSetup } from "./page-types.ts";
import { paneSizes } from "./pane-sizes.ts";
import { quietGate } from "./quiet-gate.ts";
import type { CodeLink } from "./words.ts";

const LOST_MESSAGE =
	"The harness has stopped. Nothing was approved. You can close this window. Tell your agent to carry on, and it opens a new one.";

const noModifier = (event: KeyboardEvent): boolean =>
	!event.ctrlKey && !event.altKey && !event.metaKey;

/** The key goes into a box, so it is no command. */
const isTyping = ({ target }: KeyboardEvent): boolean =>
	["INPUT", "TEXTAREA"].includes((target as Element | null)?.tagName ?? "");

const isModifierKey = (key: string): boolean =>
	key === "Shift" || key === "Control" || key === "Alt" || key === "Meta";

const A_PLACE = /^(.+?)(?::(\d+)(?:-(\d+))?)?$/;
const A_NAME = /^([\p{L}_$][\p{L}\p{N}_$]*)(?:\(\))?$/u;

export const startPage = ({ root, link, now, close }: PageSetup): void => {
	const doc = root.ownerDocument;
	const makeButton = (label: string, act: () => void): HTMLButtonElement => {
		const button = doc.createElement("button");
		button.type = "button";
		button.textContent = label;
		button.addEventListener("click", act);
		return button;
	};

	const sidePane = doc.createElement("nav");
	sidePane.setAttribute("aria-label", "Files");
	const findPane = doc.createElement("div");
	findPane.className = "finder";
	const treePane = doc.createElement("div");
	treePane.className = "tree";
	sidePane.append(findPane, treePane);

	const filesPane = doc.createElement("section");
	filesPane.className = "files";
	filesPane.setAttribute("aria-label", "Code");
	const viewPane = doc.createElement("div");

	/** In a small window the file list takes the place of the code, until a file is chosen. */
	const filesButton = makeButton("Files", () =>
		showFiles(!root.classList.contains("browsing")),
	);
	filesButton.className = "browse";
	const showFiles = (isShown: boolean): void => {
		root.classList.toggle("browsing", isShown);
		filesButton.setAttribute("aria-expanded", String(isShown));
	};
	showFiles(false);

	let viewer: FileView | undefined;
	const backButton = makeButton("Back", () => viewer?.back());
	backButton.hidden = true;
	const putBackButton = makeButton("Put sizes back", () => {});
	putBackButton.hidden = true;
	const openInEditor = (): void => {
		const place = viewer?.inView();
		if (place) link.send({ type: "OPEN_IN_EDITOR", ...place });
	};
	const openEditorButton = makeButton("Open editor", openInEditor);
	openEditorButton.className = "to-editor";
	openEditorButton.setAttribute("aria-keyshortcuts", "o");
	const tools = doc.createElement("div");
	tools.className = "tools";
	tools.append(filesButton, putBackButton, backButton, openEditorButton);
	filesPane.append(tools, viewPane);

	const openFile = (path: string, line?: number, toLine?: number): void => {
		showFiles(false);
		link.send({
			...{ type: "REQUEST_FILE", path },
			...(line !== undefined && { line }),
			...(toLine !== undefined && toLine !== line && { toLine }),
		});
	};
	const names = nameFinder(findPane, {
		find: (name) => link.send({ type: "FIND_NAME", name }),
		open: openFile,
	});
	const findName = (name: string): void => {
		showFiles(true);
		names.look(name);
	};

	let paths: ReadonlySet<string> = new Set();
	const toCode: CodeLink = (code) => {
		const [, path = "", from, to] = A_PLACE.exec(code) ?? [];
		if (paths.has(path))
			return () =>
				openFile(
					path,
					from ? Number(from) : undefined,
					to ? Number(to) : undefined,
				);
		const name = A_NAME.exec(code)?.[1];
		return name === undefined ? undefined : () => findName(name);
	};

	const decision = decisionPane(doc, {
		links: {
			toCode,
			toPlace: ({ path, fromLine, toLine }) => openFile(path, fromLine, toLine),
		},
		now,
		agree: (id) => link.send({ type: "DECIDE", id, action: "approve" }),
		reply: (id, text) =>
			link.send({ type: "DECIDE", id, action: "reply", text }),
	});

	const putSizesBack = paneSizes({
		root,
		side: sidePane,
		files: filesPane,
		decision: decision.pane,
		putBackButton,
	});

	let tree: FileTree | undefined;
	const ensureViewer = (): FileView => {
		viewer ??= fileView(viewPane, {
			onName: findName,
			onWay: (canGoBack) => {
				backButton.hidden = !canGoBack;
			},
			onView: (path) => tree?.mark(path),
		});
		return viewer;
	};

	/** Kept apart from the clicks, so that the key that presses a button does not stop its click. */
	let keys: ReturnType<typeof quietGate> | undefined;

	link.onCommand((command) => {
		switch (command.type) {
			case "SHUTDOWN":
				/** Words that they never sent would be lost with the window. */
				if (!decision.holdsWords()) close();
				return;
			case "SET_TREE":
				paths = new Set(command.files);
				tree = fileTree(treePane, command, (path) => openFile(path));
				return;
			case "OPEN_FILE":
				ensureViewer().showFile(command);
				return;
			case "SHOW_DIFF":
				ensureViewer().showChange(command);
				return;
			case "CLOSE_TAB":
				viewer?.closeTab(command.path);
				return;
			case "SHOW_NAME":
				names.show(command);
				return;
			case "WITHDRAW":
				decision.withdraw(command.text);
				return;
			case "PROGRESS":
				decision.progress(command.text);
				return;
			case "SET_DECISION":
				putSizesBack();
				showFiles(false);
				decision.show(command);
				/** The decision takes some of the room that the file had. */
				viewer?.reveal();
				keys = quietGate(now());
		}
	});

	link.onLost(() => {
		const lost = decision.lose();
		if (!lost) return;
		const message = doc.createElement("p");
		message.className = "lost";
		message.setAttribute("role", "alert");
		message.textContent = lost.unsent
			? `${LOST_MESSAGE} Your reply was not sent: ${lost.unsent}`
			: LOST_MESSAGE;
		root.replaceChildren(message);
	});

	doc.addEventListener("keydown", (event) => {
		if (event.defaultPrevented || isModifierKey(event.key)) return;
		// Every key counts towards the wait, whatever it does.
		const deliberate = keys?.({ at: now(), held: event.repeat });
		if (!deliberate || !noModifier(event) || isTyping(event)) return;
		const key = event.key.toLowerCase();
		// No key agrees: a reply typed before the cursor is in its box would do so by its first "a".
		if (key === "o") openInEditor();
		else if (key === "r" && decision.startReply()) event.preventDefault();
	});
};
