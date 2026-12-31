const isPartOfPath = (before: string): boolean =>
	/[\w@/.-]$/.test(before) && !/(?:^|[^\w@/.-])\.\/$/.test(before);

/** Whether the words name this very file, and not only one whose path holds it, such as "web/src/a.ts" for "src/a.ts". */
export const namesFile = (words: string, path: string): boolean => {
	for (
		let at = words.indexOf(path);
		at !== -1;
		at = words.indexOf(path, at + 1)
	) {
		const after = words.slice(at + path.length, at + path.length + 2);
		if (!isPartOfPath(words.slice(0, at)) && !/^(?:[\w/-]|\.\w)/.test(after))
			return true;
	}
	return false;
};
