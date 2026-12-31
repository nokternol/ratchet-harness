import { expect, it } from "vitest";
import { declares, placesOf } from "../../src/hitl/places-of.ts";

it.each([
	"export function total(a) {",
	"export const total = 1;",
	"def total(prices):",
	"func (b *Basket) total() int {",
	"pub fn total<T>(a: T)",
	"let mut total = 0;",
	"enum class total {",
	"total = 5",
	"total: int = 5",
	"async function* total() {",
])("takes this for a declaration: %s", (line) => {
	expect(declares("total", line)).toBe(true);
});

it.each([
	"const x = total(a);",
	"import { total } from './a';",
	"  total = total + 1",
	"return total",
	"function add(total) {",
	"const totals = 1",
	"total == 5",
	"let sum: total",
	"may not pass the type check total the build",
])("takes this for a use: %s", (line) => {
	expect(declares("total", line)).toBe(false);
});

it("looks for a name that holds signs as it is written", () => {
	expect(declares("$el", "const $el = 1;")).toBe(true);
	expect(declares("a.b", "const aXb = 1;")).toBe(false);
});

it("takes no sentence in a document for a declaration", () => {
	const line = { path: "docs/a.md", line: 1, text: "let total be one" };
	expect(placesOf("total", [line]).places[0]?.declares).toBe(false);
});

it("never lets a long list hide the declaration", () => {
	const uses = Array.from({ length: 300 }, (_, at) => ({
		path: "a.ts",
		line: at + 1,
		text: "total()",
	}));
	const { places, more } = placesOf("total", [
		...uses,
		{ path: "z.ts", line: 1, text: "const total = 1" },
	]);
	expect(places[0]).toMatchObject({ path: "z.ts", declares: true });
	expect(places).toHaveLength(200);
	expect(more).toBe(101);
});
