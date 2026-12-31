import { posix } from "node:path";

const QUOTED = /(["'`])([^"'`\n]+)\1/g;

/** Every path that a file's text may name in quotes, from the repo's root or from the file's own folder. Most will not be files. */
export const pathsNamedIn = (path: string, text: string): string[] => {
	const named = [...text.matchAll(QUOTED)].flatMap(([, , quoted = ""]) => [
		posix.normalize(quoted),
		posix.join(posix.dirname(path), quoted),
	]);
	return [...new Set(named)];
};
