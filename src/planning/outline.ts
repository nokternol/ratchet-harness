const HEADING = /^(#{1,6})(\s+.*)$/;
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;

/** Marks each line that is inside a code block, or opens or shuts one. */
const inCode = (lines: readonly string[]): readonly boolean[] => {
	let open = "";
	return lines.map((line) => {
		const [, fence = "", rest = ""] = FENCE.exec(line) ?? [];
		if (open) {
			if (fence.startsWith(open) && !rest.trim()) open = "";
			return true;
		}
		/** Backticks with more backticks after them are code within a line. */
		if (fence.startsWith("`") && rest.includes("`")) return false;
		open = fence;
		return fence !== "";
	});
};

/** Marks each line that is in a section of one of these names, at the top two levels. */
const inSections = (
	lines: readonly string[],
	names: readonly string[],
): readonly boolean[] => {
	const code = inCode(lines);
	let level = 0;
	return lines.map((line, at) => {
		const [, hashes, title = ""] = (!code[at] && HEADING.exec(line)) || [];
		if (hashes) {
			const isNamed = names.includes(title.trim().toLowerCase());
			if (hashes.length <= 2 && isNamed) level = hashes.length;
			else if (level && hashes.length <= level) level = 0;
		}
		return level > 0;
	});
};

/** The words without the sections of these names, at the top two levels. */
export const withoutSections = (
	words: string,
	names: readonly string[],
): string => {
	const lines = words.split(/\r?\n/);
	const isIn = inSections(lines, names);
	return lines
		.filter((_, at) => !isIn[at])
		.join("\n")
		.trim();
};

/** The section of this name, at the top two levels, with its heading. */
export const sectionNamed = (words: string, name: string): string => {
	const lines = words.split(/\r?\n/);
	const isIn = inSections(lines, [name]);
	return lines.filter((_, at) => isIn[at]).join("\n");
};

/** The same words with every heading this many levels lower, so that they fit under another. */
export const lowered = (words: string, levels: number): string => {
	const lines = words.split(/\r?\n/);
	const code = inCode(lines);
	return lines
		.map((line, at) =>
			code[at]
				? line
				: line.replace(
						HEADING,
						(_, hashes: string, title: string) =>
							"#".repeat(Math.min(6, hashes.length + levels)) + title,
					),
		)
		.join("\n");
};

/** Puts code in a block that no fence inside it can shut. */
export const fenced = (code: string): string => {
	const longest = Math.max(
		2,
		...[...code.matchAll(/`{3,}/g)].map(([ticks]) => ticks.length),
	);
	const fence = "`".repeat(longest + 1);
	return `${fence}\n${code}\n${fence}`;
};
