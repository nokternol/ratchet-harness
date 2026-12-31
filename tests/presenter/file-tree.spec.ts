import { expect, it, vi } from "vitest";
import { fileTree } from "../../packages/presenter/src/file-tree.ts";
import { aWindowBody } from "../support/a-decision.ts";

const files = ["src/b.ts", "README.md", "src/a/z.ts", "src/a.ts", "docs/x.md"];

const aTree = (given: readonly string[] = files) => {
	const { body } = aWindowBody();
	const open = vi.fn<(path: string) => void>();
	const tree = fileTree(body, { rootName: "shop", files: given }, open);
	return { root: body, open, ...tree };
};

/** A tree with every folder opened. */
const anOpenTree = () => {
	const tree = aTree();
	tree.mark("docs/x.md");
	tree.mark("src/a/z.ts");
	return tree;
};

const titles = (root: HTMLElement) =>
	[...root.querySelectorAll("button")].map((button) => button.title);

const chosen = (root: HTMLElement) =>
	root.querySelector<HTMLButtonElement>('button[title="src/a/z.ts"]');

it("names the repo", () => {
	expect(aTree().root.textContent).toContain("shop");
});

it("puts folders first, in order", () => {
	const summaries = [...anOpenTree().root.querySelectorAll("summary")];
	expect(summaries.map((summary) => summary.textContent)).toEqual([
		"docs",
		"src",
		"a",
	]);
});

it("puts files in order", () => {
	expect(titles(anOpenTree().root)).toEqual([
		"docs/x.md",
		"src/a/z.ts",
		"src/a.ts",
		"src/b.ts",
		"README.md",
	]);
});

it("shows only a file's own name", () => {
	expect(chosen(anOpenTree().root)?.textContent).toBe("z.ts");
});

it("opens the file that is chosen", () => {
	const { root, open } = anOpenTree();
	chosen(root)?.click();
	expect(open.mock.calls).toEqual([["src/a/z.ts"]]);
});

it("keeps folders closed", () => {
	expect(aTree().root.querySelectorAll("details[open]")).toHaveLength(0);
});

it("shows markup in a name as plain text", () => {
	expect(aTree(["<img src=x>.ts"]).root.querySelector("img")).toBeNull();
});

it("takes the place of the tree before", () => {
	const { root, open } = aTree();
	fileTree(root, { rootName: "shop", files: ["one.ts"] }, open);
	expect(titles(root)).toEqual(["one.ts"]);
});

it("makes only what is in open folders", () => {
	expect(titles(aTree().root)).toEqual(["README.md"]);
});

it("marks the one file in view", () => {
	const { root, mark } = aTree();
	mark("README.md");
	mark("src/a/z.ts");
	const marked = [...root.querySelectorAll<HTMLElement>("[aria-current]")];
	expect(marked.map((one) => one.title)).toEqual(["src/a/z.ts"]);
});
