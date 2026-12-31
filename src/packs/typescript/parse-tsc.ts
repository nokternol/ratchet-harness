import type { FailureItem } from "../../core/index.ts";

export const parseTsc = (text: string): FailureItem[] => {
	const failures: FailureItem[] = [];
	let current: FailureItem | undefined;
	for (const line of text.split("\n")) {
		const match = /^(.*?)\((\d+),\d+\): error (\w+): (.*)$/.exec(line);
		if (match) {
			const file = match[1];
			const lineNumber = match[2];
			const code = match[3];
			const message = match[4];
			if (
				file === undefined ||
				lineNumber === undefined ||
				code === undefined ||
				message === undefined
			) {
				current = undefined;
				continue;
			}
			current = {
				stage: "build",
				file,
				line: Number(lineNumber),
				code,
				message,
			};
			failures.push(current);
		} else if (/^\s+/.test(line) && current) {
			current.message += `\n${line}`;
		} else {
			current = undefined;
		}
	}
	return failures;
};
