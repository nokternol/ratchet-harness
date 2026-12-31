// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { type CodeLink, layOut } from "../../packages/presenter/src/words.ts";

const html = (text: string, linkTo?: CodeLink) =>
	layOut(document, text, linkTo)
		.map((one) => one.outerHTML)
		.join("");

it.each([
	["one\n\ntwo", "<p>one</p><p>two</p>"],
	["one\ntwo", "<p>one\ntwo</p>"],
	[
		"Do:\n- a\n- b\nThen c",
		"<p>Do:</p><ul><li>a</li><li>b</li></ul><p>Then c</p>",
	],
	["1. a\n2. b", "<ol><li>a</li><li>b</li></ol>"],
	["a **b `c`** d", "<p>a <strong>b <code>c</code></strong> d</p>"],
	["2 * 3 * 4", "<p>2 * 3 * 4</p>"],
	["an `open", "<p>an `open</p>"],
])("lays out %j", (text, expected) => {
	expect(html(text)).toBe(expected);
});

it("makes no element from markup, in words or in code", () => {
	const markup = "<img src=x onerror=alert(1)>";
	expect(html(`${markup} \`${markup}\` **${markup}**`)).not.toContain("<img");
});
