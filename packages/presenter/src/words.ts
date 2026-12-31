/** What a piece of code in the words leads to. */
export type CodeLink = (code: string) => (() => void) | undefined;

const INLINE = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
const BULLET = /^\s*[-*]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

const codeIn = (doc: Document, text: string, linkTo: CodeLink): HTMLElement => {
	const code = doc.createElement("code");
	code.textContent = text;
	const go = linkTo(text);
	if (!go) return code;
	const button = doc.createElement("button");
	button.type = "button";
	button.className = "link";
	button.append(code);
	button.addEventListener("click", go);
	return button;
};

const inline = (
	doc: Document,
	text: string,
	linkTo: CodeLink,
): (string | Node)[] => {
	const parts: (string | Node)[] = [];
	let done = 0;
	for (const match of text.matchAll(INLINE)) {
		const [whole, code, strong = ""] = match;
		parts.push(text.slice(done, match.index));
		if (code !== undefined) parts.push(codeIn(doc, code, linkTo));
		else {
			const bold = doc.createElement("strong");
			bold.append(...inline(doc, strong, linkTo));
			parts.push(bold);
		}
		done = match.index + whole.length;
	}
	return [...parts, text.slice(done)];
};

type Kind = "ul" | "ol" | "p";

const kindOf = (line: string): Kind => {
	if (BULLET.test(line)) return "ul";
	return NUMBER.test(line) ? "ol" : "p";
};

const MARKS: Readonly<Record<Kind, RegExp>> = {
	ul: BULLET,
	ol: NUMBER,
	p: /^/,
};

/** Lays out plain words: paragraphs, lists, bold and code. Every word goes in as text, so none can run as code. */
export const layOut = (
	doc: Document,
	text: string,
	linkTo: CodeLink = () => undefined,
): HTMLElement[] => {
	const blocks: HTMLElement[] = [];
	let open: { readonly kind: Kind; readonly block: HTMLElement } | undefined;
	const blockFor = (kind: Kind): HTMLElement => {
		if (open?.kind === kind) return open.block;
		const block = doc.createElement(kind);
		blocks.push(block);
		open = { kind, block };
		return block;
	};
	for (const line of text.split("\n")) {
		if (!line.trim()) {
			if (open?.kind === "p") open = undefined;
			continue;
		}
		const kind = kindOf(line);
		const block = blockFor(kind);
		const words = inline(doc, line.replace(MARKS[kind], ""), linkTo);
		if (kind === "p") {
			block.append(...(block.childNodes.length > 0 ? ["\n"] : []), ...words);
			continue;
		}
		const item = doc.createElement("li");
		item.append(...words);
		block.append(item);
	}
	return blocks;
};
