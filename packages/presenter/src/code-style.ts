import { javascript } from "@codemirror/lang-javascript";
import { markdown } from "@codemirror/lang-markdown";
import {
	HighlightStyle,
	type Language,
	StreamLanguage,
	type StreamParser,
	syntaxHighlighting,
} from "@codemirror/language";
import {
	c,
	cpp,
	csharp,
	dart,
	java,
	kotlin,
	scala,
} from "@codemirror/legacy-modes/mode/clike";
import { css, less, sCSS } from "@codemirror/legacy-modes/mode/css";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { go } from "@codemirror/legacy-modes/mode/go";
import { groovy } from "@codemirror/legacy-modes/mode/groovy";
import { haskell } from "@codemirror/legacy-modes/mode/haskell";
import { json } from "@codemirror/legacy-modes/mode/javascript";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { python } from "@codemirror/legacy-modes/mode/python";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { rust } from "@codemirror/legacy-modes/mode/rust";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { standardSQL } from "@codemirror/legacy-modes/mode/sql";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { html, xml } from "@codemirror/legacy-modes/mode/xml";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import type { Extension } from "@codemirror/state";
import { tags } from "@lezer/highlight";

/** Each way to colour code, by the file endings and the names it goes by in Markdown. */
const PARSERS: readonly (readonly [StreamParser<unknown>, string])[] = [
	[c, "c h"],
	[cpp, "cpp cc cxx hpp hh c++"],
	[csharp, "cs csharp c#"],
	[css, "css"],
	[dart, "dart"],
	[dockerFile, "dockerfile"],
	[go, "go golang"],
	[groovy, "groovy gradle"],
	[haskell, "hs haskell"],
	[html, "html htm vue svelte"],
	[java, "java"],
	[json, "json jsonc"],
	[kotlin, "kt kts kotlin"],
	[less, "less"],
	[lua, "lua"],
	[powerShell, "ps1 powershell"],
	[python, "py pyi python"],
	[ruby, "rb ruby rake gemfile rakefile"],
	[rust, "rs rust"],
	[sCSS, "scss"],
	[scala, "scala sc"],
	[shell, "sh bash zsh shell"],
	[standardSQL, "sql"],
	[swift, "swift"],
	[toml, "toml"],
	[xml, "xml svg xsd csproj"],
	[yaml, "yaml yml"],
];

const SCRIPT = /^(?:[cm]?[jt]sx?|javascript|typescript)$/;

const script = javascript({ typescript: true, jsx: true });
const made = new Map<StreamParser<unknown>, Language>();

/** The language that goes by this name, or nothing when it has no colours here. */
export const languageNamed = (name: string): Language | null => {
	const wanted = name.toLowerCase();
	if (SCRIPT.test(wanted)) return script.language;
	const parser = PARSERS.find(([, names]) =>
		names.split(" ").includes(wanted),
	)?.[0];
	if (!parser) return null;
	const language = made.get(parser) ?? StreamLanguage.define(parser);
	made.set(parser, language);
	return language;
};

const plan = markdown({
	codeLanguages: (info) => languageNamed(info.split(/\s/)[0] ?? ""),
});

const coloursFor = (path: string): Extension => {
	const name = path.split("/").at(-1) ?? path;
	const ending = name.split(".").at(-1) ?? "";
	if (/^(?:md|mdx|markdown)$/i.test(ending)) return plan;
	return languageNamed(ending) ?? [];
};

/** The colours are named in page.css, so that they follow light and dark. */
const style = HighlightStyle.define([
	{
		tag: [tags.keyword, tags.modifier, tags.operatorKeyword],
		color: "var(--code-keyword)",
	},
	{
		tag: [tags.string, tags.special(tags.string), tags.regexp],
		color: "var(--code-string)",
	},
	{
		tag: [tags.comment, tags.meta, tags.processingInstruction],
		color: "var(--code-comment)",
	},
	{
		tag: [tags.number, tags.bool, tags.null, tags.atom],
		color: "var(--code-number)",
	},
	{
		tag: [tags.typeName, tags.className, tags.namespace, tags.tagName],
		color: "var(--code-type)",
	},
	{
		tag: [
			tags.function(tags.variableName),
			tags.function(tags.definition(tags.variableName)),
			tags.definition(tags.variableName),
			tags.link,
		],
		color: "var(--code-name)",
	},
	{ tag: tags.heading, fontWeight: "700" },
	{ tag: tags.strong, fontWeight: "700" },
	{ tag: tags.emphasis, fontStyle: "italic" },
	{ tag: tags.monospace, color: "var(--code-string)" },
]);

/** The colours for one file. A kind of file that is not known stays plain. */
export const coloured = (path: string): Extension => [
	syntaxHighlighting(style),
	coloursFor(path),
];
