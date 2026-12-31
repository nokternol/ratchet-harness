interface FolderNode {
	readonly folders: Map<string, FolderNode>;
	readonly files: { readonly name: string; readonly path: string }[];
}

export interface FileTree {
	/** Marks the file that is in view, and opens the folders that hold it. */
	mark(path: string | undefined): void;
}

const createFolder = (): FolderNode => ({
	folders: new Map(),
	files: [],
});

const insertPath = (root: FolderNode, path: string): void => {
	const parts = path.split("/");
	let current = root;
	for (const part of parts.slice(0, -1)) {
		let next = current.folders.get(part);
		if (!next) {
			next = createFolder();
			current.folders.set(part, next);
		}
		current = next;
	}
	const name = parts[parts.length - 1] ?? path;
	current.files.push({ name, path });
};

interface Making {
	readonly doc: Document;
	readonly open: (path: string) => void;
	readonly buttons: Map<string, HTMLElement>;
	/** Opens a folder, by its path, once it has been made. */
	readonly folders: Map<string, () => void>;
}

const renderFolder = (
	making: Making,
	node: FolderNode,
	above: string,
): HTMLElement => {
	const { doc, open, buttons, folders } = making;
	const list = doc.createElement("ul");
	const inOrder = [...node.folders].sort(([a], [b]) => a.localeCompare(b));
	for (const [name, child] of inOrder) {
		const path = `${above}${name}/`;
		const details = doc.createElement("details");
		const summary = doc.createElement("summary");
		summary.textContent = name;
		details.append(summary);
		/** A big project has more files than anyone opens, so each folder waits. */
		const fill = (): void => {
			if (details.childElementCount === 1)
				details.append(renderFolder(making, child, path));
		};
		details.addEventListener("toggle", () => {
			if (details.open) fill();
		});
		folders.set(path, () => {
			fill();
			details.open = true;
		});
		const item = doc.createElement("li");
		item.append(details);
		list.append(item);
	}
	const sortedFiles = [...node.files].sort((a, b) =>
		a.name.localeCompare(b.name),
	);
	for (const file of sortedFiles) {
		const button = doc.createElement("button");
		button.type = "button";
		button.textContent = file.name;
		button.title = file.path;
		button.addEventListener("click", () => open(file.path));
		buttons.set(file.path, button);
		const item = doc.createElement("li");
		item.append(button);
		list.append(item);
	}
	return list;
};

export const fileTree = (
	root: HTMLElement,
	tree: { readonly rootName: string; readonly files: readonly string[] },
	open: (path: string) => void,
): FileTree => {
	const doc = root.ownerDocument;
	const folder = createFolder();
	for (const file of tree.files) insertPath(folder, file);
	const buttons = new Map<string, HTMLElement>();
	const folders = new Map<string, () => void>();
	const making: Making = { doc, open, buttons, folders };
	const heading = doc.createElement("h2");
	heading.textContent = tree.rootName;
	root.replaceChildren(heading, renderFolder(making, folder, ""));

	let marked: HTMLElement | undefined;
	return {
		mark: (path) => {
			marked?.removeAttribute("aria-current");
			marked = undefined;
			if (path === undefined) return;
			for (const { index } of path.matchAll(/\//g))
				folders.get(path.slice(0, index + 1))?.();
			marked = buttons.get(path);
			marked?.setAttribute("aria-current", "true");
			marked?.scrollIntoView?.({ block: "nearest" });
		},
	};
};
