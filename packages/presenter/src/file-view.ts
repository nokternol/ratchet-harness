import { javascript } from "@codemirror/lang-javascript";
import {
	defaultHighlightStyle,
	syntaxHighlighting,
} from "@codemirror/language";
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
import type { FileView, Place, ShownChange, ShownFile } from "./page-types.ts";

type TabItem =
	| { readonly kind: "file"; readonly file: ShownFile }
	| { readonly kind: "change"; readonly change: ShownChange };

interface Destroyable {
	destroy(): void;
}

const SCRIPT = /\.[cm]?[jt]sx?$/;

const reading = (path: string): Extension[] => [
	EditorState.readOnly.of(true),
	EditorView.editable.of(false),
	lineNumbers(),
	EditorView.lineWrapping,
	syntaxHighlighting(defaultHighlightStyle),
	SCRIPT.test(path) ? javascript({ typescript: true, jsx: true }) : [],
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

const mountItem = (parent: HTMLElement, item: TabItem): Destroyable => {
	if (item.kind === "file") {
		const { path, content, highlight } = item.file;
		const view = new EditorView({
			parent,
			doc: content,
			extensions: [...reading(path), markExtension(highlight)],
		});
		const line = firstMarkedLine(item.file);
		if (line !== undefined) {
			const { from } = view.state.doc.line(line);
			view.dispatch({
				effects: EditorView.scrollIntoView(from, { y: "center" }),
			});
		}
		return view;
	}
	return new MergeView({
		parent,
		a: { doc: item.change.before, extensions: reading(item.change.path) },
		b: { doc: item.change.after, extensions: reading(item.change.path) },
		collapseUnchanged: { margin: 3, minSize: 6 },
	});
};

export const fileView = (root: HTMLElement): FileView => {
	const { ownerDocument: document } = root;
	const tablist = document.createElement("div");
	tablist.setAttribute("role", "tablist");
	const body = document.createElement("div");
	root.append(tablist, body);

	const tabs: TabItem[] = [];
	let activePath: string | undefined;
	let mounted: Destroyable | undefined;

	const pathOf = (item: TabItem): string =>
		item.kind === "file" ? item.file.path : item.change.path;

	const renderTabs = () => {
		tablist.replaceChildren();
		for (const item of tabs) {
			const path = pathOf(item);
			const button = document.createElement("button");
			button.type = "button";
			button.setAttribute("role", "tab");
			button.setAttribute("aria-selected", String(path === activePath));
			button.textContent = path;
			button.addEventListener("click", () => {
				if (activePath === path) return;
				activePath = path;
				render();
			});
			tablist.append(button);
		}
	};

	const renderBody = () => {
		mounted?.destroy();
		mounted = undefined;
		body.replaceChildren();
		const active = tabs.find((item) => pathOf(item) === activePath);
		if (active) mounted = mountItem(body, active);
	};

	const render = () => {
		renderTabs();
		renderBody();
	};

	const upsert = (item: TabItem) => {
		const path = pathOf(item);
		const index = tabs.findIndex((existing) => pathOf(existing) === path);
		if (index === -1) tabs.push(item);
		else tabs[index] = item;
		activePath = path;
		render();
	};

	return {
		showFile: (file) => upsert({ kind: "file", file }),
		showChange: (change) => upsert({ kind: "change", change }),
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
		inView: () => {
			const active = tabs.find((item) => pathOf(item) === activePath);
			return active ? placeFor(active) : undefined;
		},
	};
};
