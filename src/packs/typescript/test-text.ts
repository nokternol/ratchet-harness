import type { ListedTest, TestTextRules } from "../../core/index.ts";

const escapeRegExp = (value: string): string =>
	value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isWordChar = (ch: string | undefined): boolean =>
	ch !== undefined && /[\w$]/.test(ch);

const isQuote = (ch: string): boolean => ch === '"' || ch === "'" || ch === "`";

const readStringLiteralEnd = (source: string, start: number): number => {
	const quote = source[start];
	let j = start + 1;
	while (j < source.length) {
		if (source[j] === "\\") {
			j += 2;
			continue;
		}
		if (source[j] === quote) {
			return j + 1;
		}
		j += 1;
	}
	return j;
};

const skipWhitespace = (source: string, start: number): number => {
	let j = start;
	while (j < source.length && /\s/.test(source[j] ?? "")) {
		j += 1;
	}
	return j;
};

const appendSpaceIfNeeded = (out: string[], next: string | undefined): void => {
	if (isWordChar(out.at(-1)?.at(-1)) && isWordChar(next)) {
		out.push(" ");
	}
};

const isTrailingComma = (source: string, commaIndex: number): boolean => {
	const next = source[skipWhitespace(source, commaIndex + 1)];
	return next === ")" || next === "]" || next === "}";
};

/** Where a comment that starts here ends, or here when none does. */
const skipComment = (source: string, start: number): number => {
	const opening = source.slice(start, start + 2);
	if (opening !== "//" && opening !== "/*") return start;
	const isLine = opening === "//";
	const end = source.indexOf(isLine ? "\n" : "*/", start + 2);
	if (end < 0) return source.length;
	return isLine ? end : end + 2;
};

/** The same text in one kind of quote, so that either kind matches. */
const inOneQuote = (literal: string): string =>
	literal.startsWith("'")
		? JSON.stringify(literal.slice(1, -1).replaceAll("\\'", "'"))
		: literal;

/** The code alone: no comments, one kind of quote, and no layout outside quoted text. */
const normalizeCode = (source: string): string => {
	const out: string[] = [];
	let i = 0;
	while (i < source.length) {
		const ch = source[i] ?? "";
		const afterComment = skipComment(source, i);
		if (isQuote(ch)) {
			const end = readStringLiteralEnd(source, i);
			out.push(inOneQuote(source.slice(i, end)));
			i = end;
		} else if (afterComment > i) {
			i = afterComment;
		} else if (/\s/.test(ch)) {
			i = skipWhitespace(source, i + 1);
			appendSpaceIfNeeded(out, source[i]);
		} else {
			if (ch !== "," || !isTrailingComma(source, i)) out.push(ch);
			i += 1;
		}
	}
	return out.join("");
};

const countExpects = (code: string): number =>
	code.match(/\bexpect\(/g)?.length ?? 0;

/** Where a test's name stands. Writers keep its words, but often not its capitals. */
const placeOf = (name: string, code: string): number =>
	code.search(new RegExp(escapeRegExp(JSON.stringify(name)), "i"));

/** The code that follows each test's name, up to the next test's. */
const bodiesIn = (
	tests: readonly ListedTest[],
	code: string,
): ReadonlyMap<ListedTest, string> => {
	const starts = tests
		.map((test) => ({ test, at: placeOf(test.name, code) }))
		.filter(({ at }) => at >= 0)
		.sort((a, b) => a.at - b.at);
	return new Map(
		starts.map(({ test, at }, index) => [
			test,
			code.slice(at, starts[index + 1]?.at),
		]),
	);
};

/** Extracts quoted strings and numbers from code marks on the entry's Given line. */
const givenValues = (
	entry: string,
): { quoted: string[]; numbers: string[] } => {
	const givenMatch = entry.match(/^\s*-?\s*Given:\s*(.*)$/im);
	if (!givenMatch) {
		return { quoted: [], numbers: [] };
	}
	const line = givenMatch[1] ?? "";
	const quoted: string[] = [];
	const numbers: string[] = [];

	for (const codeMatch of line.matchAll(/`([^`]+)`/g)) {
		const code = codeMatch[1] ?? "";
		const withoutQuotes = code.replace(
			/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g,
			(q) => {
				quoted.push(q);
				return " ";
			},
		);
		for (const numMatch of withoutQuotes.matchAll(
			/(?<![\w.])-?\d+(?:\.\d+)?(?![\w.])/g,
		)) {
			numbers.push(numMatch[0]);
		}
	}

	return { quoted, numbers };
};

const hasNumber = (text: string, value: string): boolean =>
	new RegExp(`(?<![\\w.])${escapeRegExp(value)}(?![\\w.])`).test(text);

/** What one listed test lacks. Its inputs may stand above it, as those of a table do. */
const faultsOfOne = (
	{ name, assertion, entry }: ListedTest,
	body: string | undefined,
	code: string,
): string[] => {
	if (body === undefined) return [`No test is called "${name}"`];
	const { quoted, numbers } = givenValues(entry);
	const lost = [
		...quoted.filter((given) => !code.includes(inOneQuote(given))),
		...numbers.filter((given) => !hasNumber(code, given)),
	];
	return [
		...(body.includes(asCode(assertion))
			? []
			: [`Missing assertion for "${name}": ${assertion}`]),
		...lost.map((given) => `Missing Given ${given} for "${name}"`),
	];
};

const asCode = (assertion: string): string =>
	normalizeCode(assertion).replace(/;$/, "");

/** Names what a written test file lacks or adds against its entries. */
const textFaults = (tests: readonly ListedTest[], text: string): string[] => {
	const code = normalizeCode(text);
	const bodies = bodiesIn(tests, code);
	const wanted = tests
		.map(({ assertion }) => countExpects(asCode(assertion)))
		.reduce((sum, one) => sum + one, 0);
	const found = countExpects(code);
	return [
		...tests.flatMap((test) => faultsOfOne(test, bodies.get(test), code)),
		...(found === wanted
			? []
			: [`Expected ${wanted} expect( calls, found ${found}`]),
	];
};

const IS_TYPESCRIPT = /\.[cm]?tsx?$/;
/** A declared value, up to the semicolon that ends it. One inside its type is followed by more of the type. */
const DECLARED_VALUE =
	/^export declare const (\w+): ([\s\S]*?);(?=\s*(?![\s\S])|\n+(?![\s})\]]))/gm;

/** A browser refuses to import a name that a file only declares, so each is given a value. Using it before it is built still fails. */
const standIn = (path: string, contract: string): string =>
	IS_TYPESCRIPT.test(path)
		? contract.replace(
				DECLARED_VALUE,
				(_, name: string, type: string) =>
					`export const ${name}: ${type} = undefined as never;`,
			)
		: contract;

/** Test files that say what they expect with expect(...), as Vitest and Jest do. */
export const typescriptTestText: TestTextRules = {
	faults: ({ tests }, content) => textFaults(tests, content),
	isOneAssertion: (code) => countExpects(code) === 1,
	standIn,
};
