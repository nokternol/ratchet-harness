import { expect, it } from "vitest";
import { sizeAfter } from "../../packages/presenter/src/split-bar.ts";

const limits = { least: 100, most: 500 };

it.each([
	{ what: "moves with the drag", moved: 50, size: 350 },
	{ what: "never hides the pane", moved: -900, size: 100 },
	{ what: "never fills the window", moved: 900, size: 500 },
])("$what", ({ moved, size }) => {
	expect(sizeAfter(300, moved, limits)).toBe(size);
});
