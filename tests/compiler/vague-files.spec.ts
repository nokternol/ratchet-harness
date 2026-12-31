import { expect, it } from "vitest";
import { vagueFiles } from "../../src/compiler/vague-files.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	["a pattern", ["src/*.ts"]],
	["two files", ["src/a.ts", "src/b.ts"]],
])("refuses the plainest work when it writes %s", (_, writes) => {
	expect(vagueFiles([aDraft({ id: "login", writes })])).toEqual([
		{ kind: "VAGUE_FILE", slice: "login", writes },
	]);
});

it.each([
	["the plainest work with one file", aDraft({ writes: ["src/a.ts"] })],
	[
		"harder work with a pattern",
		aDraft({ writes: ["src/**"], signals: { estimated_file_count: 4 } }),
	],
])("allows %s", (_, draft) => {
	expect(vagueFiles([draft])).toEqual([]);
});
