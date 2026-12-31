import type { FoundLine } from "../gates/index.ts";
import type { HarnessCommand } from "./protocol.ts";

type Places = Omit<Extract<HarnessCommand, { type: "SHOW_NAME" }>, "type">;

/** The most places shown at once. */
const MOST_PLACES = 200;
const LONGEST_TEXT = 200;

/** Words that come before a new name, across many languages. */
const DECLARING =
	"function|def|defp|defmodule|class|fn|func|fun|type|typedef|typealias|interface|struct|enum|trait|const|let|var|val|module|mod|record|object|protocol|sub|proc|macro|union|namespace";

const escaped = (name: string): string =>
	name.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Files of prose, where such words mean nothing. */
const PROSE = /\.(?:md|mdx|txt|rst|adoc)$/i;

/** Whether a line looks like the one that declares this name. It is a guess: only a tool made for the language could be sure. */
export const declares = (name: string, text: string): boolean => {
	const it = `${escaped(name)}(?![\\w$])`;
	/** A Go method's receiver, or a second such word, as in "let mut" or "enum class", may come between. */
	const afterWord = `(?:^|[^\\w$.])(?:${DECLARING})\\*?(?:\\s*\\([^)]*\\))?\\s+(?:(?:mut|class|struct|static|ref)\\s+)?[*&]?${it}`;
	const assignedAtTheEdge = `^${it}\\s*(?::[^=]*)?=(?![=>])`;
	return new RegExp(`${afterWord}|${assignedAtTheEdge}`).test(text);
};

/** Where a name is, the likely declarations first, so that a long list never hides them. */
export const placesOf = (name: string, lines: readonly FoundLine[]): Places => {
	const places = lines.map((one) => ({
		...one,
		text: one.text.trim().slice(0, LONGEST_TEXT),
		declares: !PROSE.test(one.path) && declares(name, one.text.slice(0, 1000)),
	}));
	const ordered = [
		...places.filter((one) => one.declares),
		...places.filter((one) => !one.declares),
	];
	return {
		name,
		places: ordered.slice(0, MOST_PLACES),
		more: Math.max(0, ordered.length - MOST_PLACES),
	};
};
