const NAME = /[\p{L}\p{N}_$]+/gu;

/** The name that covers this place in a line of code. Numbers are no names. */
export const nameAt = (line: string, column: number): string | undefined => {
	for (const { 0: name, index } of line.matchAll(NAME))
		if (index <= column && column <= index + name.length)
			return /^\p{N}/u.test(name) ? undefined : name;
	return undefined;
};
