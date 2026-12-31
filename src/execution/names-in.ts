const IN_CODE_MARKS = /`([^`]+)`/g;
const IN_QUOTES = /'([^'\s]+)'/g;
const NAME = /[A-Za-z_]\w{2,}/g;

const namesWithin = (marks: RegExp, texts: readonly string[]): string[] =>
	texts.flatMap((text) =>
		[...text.matchAll(marks)].flatMap(
			([, code = ""]) => code.match(NAME) ?? [],
		),
	);

/** The names that a slice's words give as code, and those that a failure quotes. */
export const namesIn = (
	words: readonly string[],
	failures: readonly string[],
): string[] => [
	...new Set([
		...namesWithin(IN_CODE_MARKS, words),
		...namesWithin(IN_QUOTES, failures),
	]),
];
