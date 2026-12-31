import { SliceSandbox } from "../execution/index.ts";

export interface FilePlace {
	readonly path: string;
	readonly content: string;
	readonly highlight?: { readonly fromLine: number; readonly toLine: number };
}

/** Reads a file of the project. Throws with why when it may not be read. */
export const readProjectFile = (repoRoot: string, path: string): string => {
	const file = new SliceSandbox({
		repoRoot,
		writable: [],
		oracles: [],
		oneWayDoors: [],
	}).read(path);
	if (!file.ok) throw new Error(file.reason);
	return file.text;
};

/** Takes apart a place such as "src/a.ts:3-9". */
export const placeIn = (
	text: string,
): {
	readonly path: string;
	readonly fromLine?: number;
	readonly toLine?: number;
} => {
	const [, path, from, to] = /^(.+?):(\d+)(?:-(\d+))?$/.exec(text) ?? [];
	if (path === undefined || from === undefined) return { path: text };
	return { path, fromLine: Number(from), toLine: Number(to ?? from) };
};

/** Reads a place such as "src/a.ts:3-9". Throws with why when there is no such place. */
export const readPlace = (repoRoot: string, text: string): FilePlace => {
	const { path, fromLine, toLine } = placeIn(text);
	const content = readProjectFile(repoRoot, path);
	if (fromLine === undefined || toLine === undefined) return { path, content };
	const lines = content.trimEnd().split("\n").length;
	if (fromLine < 1 || toLine < fromLine || toLine > lines)
		throw new Error(`${path} has lines 1 to ${lines}`);
	return { path, content, highlight: { fromLine, toLine } };
};
