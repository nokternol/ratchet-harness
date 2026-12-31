// @vitest-environment happy-dom
import { expect, it, onTestFinished } from "vitest";
import { fileView } from "../../packages/presenter/src/file-view.ts";
import type {
	FileView,
	ShownChange,
	ShownFile,
} from "../../packages/presenter/src/page-types.ts";

const aFile = (path = "src/a.ts", content = "one\ntwo\nthree"): ShownFile => ({
	type: "OPEN_FILE",
	path,
	content,
});

const markedFile = (fromLine: number, toLine: number): ShownFile => ({
	...aFile(),
	highlight: { fromLine, toLine },
});

const aChange: ShownChange = {
	type: "SHOW_DIFF",
	path: "src/a.ts",
	before: "one\ntwo",
	after: "one\n2",
};

/** A view in a fresh element of the page, and what the owner sees in it. */
const aFileView = () => {
	const root = document.createElement("div");
	document.body.append(root);
	onTestFinished(() => root.remove());
	const view = fileView(root);
	const all = (selector: string) => [
		...root.querySelectorAll<HTMLElement>(selector),
	];
	const texts = (selector: string) =>
		all(selector).map((one) => one.textContent);
	return {
		...view,
		root,
		all,
		lines: () => texts(".cm-line"),
		marked: () => texts(".cm-line.marked"),
		tabs: () =>
			all('[role="tab"]').map((tab) => [
				tab.textContent,
				tab.getAttribute("aria-selected"),
			]),
		choose: (path: string) =>
			all('[role="tab"]')
				.find((tab) => tab.textContent === path)
				?.click(),
	};
};

/** A view that has been shown these files, one after the other. */
const showing = (...files: ShownFile[]) => {
	const view = aFileView();
	for (const file of files) view.showFile(file);
	return view;
};

const b = aFile("src/b.ts", "bee");

it("shows a file's lines", () => {
	expect(showing(aFile()).lines()).toEqual(["one", "two", "three"]);
});

it("marks the lines to look at", () => {
	expect(showing(markedFile(2, 3)).marked()).toEqual(["two", "three"]);
});

it("marks nothing when there is nothing to look at", () => {
	expect(showing(aFile()).marked()).toEqual([]);
});

it.each([
	[3, 9, ["three"]],
	[0, 1, ["one"]],
	[7, 9, []],
	[3, 2, []],
])("marks only lines that are there, from %i to %i", (from, to, lines) => {
	expect(showing(markedFile(from, to)).marked()).toEqual(lines);
});

it("shows markup in a file as plain text", () => {
	const view = showing(aFile("src/a.ts", "<img src=x>"));
	expect(view.root.querySelector("img")).toBeNull();
});

it.each([
	["a file", (view: FileView) => view.showFile(aFile()), ["false"]],
	[
		"a change",
		(view: FileView) => view.showChange(aChange),
		["false", "false"],
	],
])("cannot be typed in, for %s", (_, show, editable) => {
	const view = aFileView();
	show(view);
	expect(
		view.all(".cm-content").map((one) => one.getAttribute("contenteditable")),
	).toEqual(editable);
});

it("shows a change before and after", () => {
	const view = aFileView();
	view.showChange(aChange);
	expect(view.all(".cm-content").map((one) => one.textContent)).toEqual([
		"onetwo",
		"one2",
	]);
});

it("gives each path one tab", () => {
	expect(showing(aFile(), b, aFile()).tabs()).toEqual([
		["src/a.ts", "true"],
		["src/b.ts", "false"],
	]);
});

it("shows the latest text of a path", () => {
	const view = showing(aFile(), aFile("src/a.ts", "new"));
	expect(view.lines()).toEqual(["new"]);
});

it("goes back to a tab that is chosen", () => {
	const view = showing(aFile(), b);
	view.choose("src/a.ts");
	expect(view.lines()).toEqual(["one", "two", "three"]);
});

it("leaves the tab in view alone when another closes", () => {
	const view = showing(aFile(), b);
	view.closeTab("src/a.ts");
	expect(view.tabs()).toEqual([["src/b.ts", "true"]]);
});

it("shows the last tab left when the one in view closes", () => {
	const view = showing(aFile(), b, aFile("src/c.ts", "sea"));
	view.closeTab("src/c.ts");
	expect(view.lines()).toEqual(["bee"]);
});

it("is empty once every tab is closed", () => {
	const view = showing(aFile());
	view.closeTab("src/a.ts");
	expect(view.lines()).toEqual([]);
});

it("takes no notice of closing what is not open", () => {
	const view = showing(aFile());
	view.closeTab("src/x.ts");
	expect(view.tabs()).toEqual([["src/a.ts", "true"]]);
});

it.each([
	["with no file", () => {}, undefined],
	[
		"for a plain file",
		(view: FileView) => view.showFile(aFile()),
		{ path: "src/a.ts" },
	],
	[
		"for a marked file",
		(view: FileView) => view.showFile(markedFile(2, 3)),
		{ path: "src/a.ts", line: 2 },
	],
	[
		"for a change",
		(view: FileView) => view.showChange(aChange),
		{ path: "src/a.ts" },
	],
])("knows what is in view %s", (_, show, place) => {
	const view = aFileView();
	show(view);
	expect(view.inView()).toEqual(place);
});

it("knows what is in view after another tab is chosen", () => {
	const view = showing(aFile(), b);
	view.choose("src/a.ts");
	expect(view.inView()).toEqual({ path: "src/a.ts" });
});

it("stays on the tab in view when a later one closes", () => {
	const view = showing(aFile(), b, aFile("src/c.ts", "sea"));
	view.choose("src/a.ts");
	view.closeTab("src/b.ts");
	expect(view.lines()).toEqual(["one", "two", "three"]);
});

it("knows that the latest of two files is in view", () => {
	expect(showing(aFile(), b).inView()).toEqual({ path: "src/b.ts" });
});

it("goes along the tabs with the arrow keys", () => {
	const view = showing(aFile(), b);
	view
		.all('[role="tab"][aria-selected="true"]')[0]
		?.dispatchEvent(
			new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
		);
	expect(view.tabs()).toEqual([
		["src/a.ts", "true"],
		["src/b.ts", "false"],
	]);
});

it.each(["a.py", "a.go", "a.rb", "a.rs", "a.java", "a.yaml", "a.sh", "a.ts"])(
	"colours the code of %s",
	(path) => {
		const view = showing(aFile(path, 'if x == "words": return 12'));
		expect(view.all(".cm-line span").length).toBeGreaterThan(0);
	},
);

it("leaves a file of an unknown kind plain", () => {
	const view = showing(aFile("a.unknown", 'if x == "words"'));
	expect(view.all(".cm-line span")).toEqual([]);
});
