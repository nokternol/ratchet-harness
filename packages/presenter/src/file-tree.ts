interface FolderNode {
	readonly folders: Map<string, FolderNode>;
	readonly files: { readonly name: string; readonly path: string }[];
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

const renderFolder = (
	doc: Document,
	node: FolderNode,
	open: (path: string) => void,
): HTMLElement => {
	const list = doc.createElement("ul");
	const folderNames = [...node.folders.keys()].sort((a, b) =>
		a.localeCompare(b),
	);
	for (const name of folderNames) {
		const child = node.folders.get(name);
		if (!child) continue;
		const item = doc.createElement("li");
		const details = doc.createElement("details");
		const summary = doc.createElement("summary");
		summary.textContent = name;
		details.append(summary, renderFolder(doc, child, open));
		item.append(details);
		list.append(item);
	}
	const sortedFiles = [...node.files].sort((a, b) =>
		a.name.localeCompare(b.name),
	);
	for (const file of sortedFiles) {
		const item = doc.createElement("li");
		const button = doc.createElement("button");
		button.type = "button";
		button.textContent = file.name;
		button.title = file.path;
		button.addEventListener("click", () => open(file.path));
		item.append(button);
		list.append(item);
	}
	return list;
};

export const fileTree = (
	root: HTMLElement,
	tree: { readonly rootName: string; readonly files: readonly string[] },
	open: (path: string) => void,
): void => {
	const doc = root.ownerDocument;
	const folder = createFolder();
	for (const file of tree.files) {
		insertPath(folder, file);
	}
	const heading = doc.createElement("div");
	heading.textContent = tree.rootName;
	root.replaceChildren(heading, renderFolder(doc, folder, open));
};
