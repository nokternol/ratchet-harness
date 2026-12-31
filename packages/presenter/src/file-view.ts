import { MergeView } from "@codemirror/merge";
import {
	EditorState,
	type Extension,
	RangeSetBuilder,
	StateField,
	type Text,
} from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	lineNumbers,
} from "@codemirror/view";
import { coloured } from "./code-style.ts";
import { nameAt } from "./name-at.ts";
import type {
	FileView,
	InFile,
	Place,
	ShownChange,
	ShownFile,
} from "./page-types.ts";

type TabItem =
	| { readonly kind: "file"; readonly file: ShownFile }
	| { readonly kind: "change"; readonly change: ShownChange };

interface Mounted {
	destroy(): void;
	/** Brings the marked lines into view. */
	reveal?(): void;
}

/** What they left, and how far down it they were. */
interface Left {
	readonly item: TabItem;
	readonly scrolled: number;
}

const MOST_LEFT = 50;

/** A click with nothing selected asks about the name under it. */
const clicking = (onName: InFile["onName"]): Extension =>
	EditorView.domEventHandlers({
		click: (event, view) => {
			if (view.dom.ownerDocument.getSelection()?.toString()) return;
			const at = view.posAtCoords({ x: event.clientX, y: event.clientY });
			if (at === null) return;
			const line = view.state.doc.lineAt(at);
			const name = nameAt(line.text, at - line.from);
			if (name) onName(name);
		},
	});

const reading = (path: string, onName: InFile["onName"]): Extension[] => [
	EditorState.readOnly.of(true),
	EditorView.editable.of(false),
	lineNumbers(),
	EditorView.lineWrapping,
	clicking(onName),
	coloured(path),
];

const lineRange = (
	lineCount: number,
	highlight: ShownFile["highlight"],
): { readonly start: number; readonly end: number } | undefined => {
	if (!highlight) return undefined;
	const start = Math.max(1, highlight.fromLine);
	const end = Math.min(lineCount, highlight.toLine);
	return start <= end ? { start, end } : undefined;
};

const buildMarks = (
	doc: Text,
	highlight: ShownFile["highlight"],
): DecorationSet => {
	const range = lineRange(doc.lines, highlight);
	if (!range) return Decoration.none;
	const builder = new RangeSetBuilder<Decoration>();
	const mark = Decoration.line({ class: "marked" });
	for (let line = range.start; line <= range.end; line++) {
		const pos = doc.line(line).from;
		builder.add(pos, pos, mark);
	}
	return builder.finish();
};

const markExtension = (highlight: ShownFile["highlight"]): Extension =>
	StateField.define<DecorationSet>({
		create: (state) => buildMarks(state.doc, highlight),
		update: (decorations) => decorations,
		provide: (field) => EditorView.decorations.from(field),
	});

const firstMarkedLine = (file: ShownFile): number | undefined => {
	const lineCount = file.content.split("\n").length;
	return lineRange(lineCount, file.highlight)?.start;
};

const placeFor = (item: TabItem): Place => {
	if (item.kind === "change") return { path: item.change.path };
	const line = firstMarkedLine(item.file);
	return line === undefined
		? { path: item.file.path }
		: { path: item.file.path, line };
};

const mountItem = (
	parent: HTMLElement,
	item: TabItem,
	onName: InFile["onName"],
	/** Not one they come back to, which stays as they left it. */
	isNew: boolean,
): Mounted => {
	if (item.kind === "file") {
		const { path, content, highlight, problem } = item.file;
		if (problem !== undefined) {
			const note = parent.ownerDocument.createElement("p");
			note.className = "hint";
			note.textContent = `This file cannot be shown here. ${problem}`;
			parent.append(note);
			return { destroy: () => note.remove() };
		}
		const view = new EditorView({
			parent,
			doc: content,
			extensions: [...reading(path, onName), markExtension(highlight)],
		});
		const reveal = () => {
			const line = firstMarkedLine(item.file);
			if (line === undefined) return;
			const { from } = view.state.doc.line(line);
			view.dispatch({
				effects: EditorView.scrollIntoView(from, { y: "start", yMargin: 48 }),
			});
		};
		if (isNew) reveal();
		return { destroy: () => view.destroy(), reveal };
	}
	return new MergeView({
		parent,
		a: {
			doc: item.change.before,
			extensions: reading(item.change.path, onName),
		},
		b: {
			doc: item.change.after,
			extensions: reading(item.change.path, onName),
		},
		collapseUnchanged: { margin: 3, minSize: 6 },
	});
};

export const fileView = (
	root: HTMLElement,
	{ onName, onWay, onView }: InFile = {
		onName: () => {},
		onWay: () => {},
		onView: () => {},
	},
): FileView => {
	const { ownerDocument: document } = root;
	const tablist = document.createElement("div");
	tablist.setAttribute("role", "tablist");
	tablist.setAttribute("aria-label", "Open files");
	const body = document.createElement("div");
	body.id = "code";
	body.className = "code";
	body.tabIndex = 0;
	body.setAttribute("role", "tabpanel");
	root.append(tablist, body);

	const tabs: TabItem[] = [];
	const left: Left[] = [];
	let activePath: string | undefined;
	let mounted: Mounted | undefined;

	const pathOf = (item: TabItem): string =>
		item.kind === "file" ? item.file.path : item.change.path;

	const activeItem = () => tabs.find((item) => pathOf(item) === activePath);

	/** Notes what is in view, before the owner goes elsewhere. */
	const leave = () => {
		const item = activeItem();
		if (!item) return;
		left.push({ item, scrolled: body.scrollTop });
		if (left.length > MOST_LEFT) left.shift();
		onWay(true);
	};

	const choose = (path: string) => {
		if (activePath === path) return;
		leave();
		activePath = path;
		render();
	};

	/** The whole path is read out and copied, and page.css may cut its folders short. */
	const tabFor = (path: string): HTMLButtonElement => {
		const button = document.createElement("button");
		const isActive = path === activePath;
		button.type = "button";
		button.title = path;
		button.tabIndex = isActive ? 0 : -1;
		button.setAttribute("role", "tab");
		button.setAttribute("aria-selected", String(isActive));
		button.setAttribute("aria-controls", body.id);
		const nameStart = path.lastIndexOf("/") + 1;
		const folders = document.createElement("span");
		folders.className = "folders";
		folders.textContent = path.slice(0, nameStart);
		button.append(folders, path.slice(nameStart));
		button.addEventListener("click", () => choose(path));
		return button;
	};

	const renderTabs = () => {
		const hadFocus = tablist.contains(document.activeElement);
		tablist.replaceChildren(...tabs.map((item) => tabFor(pathOf(item))));
		const active = tablist.querySelector<HTMLElement>("[aria-selected=true]");
		active?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
		if (hadFocus) active?.focus();
		if (activePath) body.setAttribute("aria-label", activePath);
		onView(activePath);
	};

	tablist.addEventListener("keydown", (event) => {
		const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		const at = tabs.findIndex((item) => pathOf(item) === activePath);
		const next = step && tabs.at((at + step) % tabs.length);
		if (!next) return;
		event.preventDefault();
		choose(pathOf(next));
	});

	const renderBody = (isNew: boolean) => {
		mounted?.destroy();
		mounted = undefined;
		body.replaceChildren();
		const active = activeItem();
		if (active) mounted = mountItem(body, active, onName, isNew);
	};

	const render = (isNew = true) => {
		renderTabs();
		renderBody(isNew);
	};

	const upsert = (item: TabItem, isNew = true) => {
		const path = pathOf(item);
		const index = tabs.findIndex((existing) => pathOf(existing) === path);
		if (index === -1) tabs.push(item);
		else tabs[index] = item;
		activePath = path;
		render(isNew);
	};

	return {
		showFile: (file) => {
			if (file.asked) leave();
			upsert({ kind: "file", file });
		},
		showChange: (change) => upsert({ kind: "change", change }),
		back: () => {
			const last = left.pop();
			if (!last) return;
			onWay(left.length > 0);
			upsert(last.item, false);
			body.scrollTop = last.scrolled;
		},
		closeTab: (path) => {
			const index = tabs.findIndex((item) => pathOf(item) === path);
			if (index === -1) return;
			tabs.splice(index, 1);
			if (activePath === path) {
				const last = tabs[tabs.length - 1];
				activePath = last ? pathOf(last) : undefined;
			}
			render();
		},
		reveal: () => mounted?.reveal?.(),
		inView: () => {
			const active = activeItem();
			return active ? placeFor(active) : undefined;
		},
	};
};
