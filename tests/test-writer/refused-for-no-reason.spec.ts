import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { ListedFile } from "../../src/core/index.ts";
import { typescriptTestText } from "../../src/packs/typescript/test-text.ts";
import type { TestTry } from "../../src/test-writer/index.ts";
import { runFaults } from "../../src/test-writer/test-faults.ts";
import { writtenByOneOf } from "../../src/test-writer/test-writer.ts";
import { aModel } from "../support/a-model.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const file = "tests/total.spec.ts";
const listed: ListedFile = {
	judges: ["src/total.ts"],
	tests: [
		{
			name: "Adds two times",
			entry: "- Given: nothing else",
			assertion: "expect(total(1, 2)).toBe(3)",
			passesAlready: false,
		},
	],
};
const written = (name: string) =>
	`import { expect, it } from "vitest";\nimport { total } from "../src/total.ts";\nit("${name}", () => {\n\texpect(total(1, 2)).toBe(3);\n});\n`;
const reply = (name: string) => JSON.stringify({ content: written(name) });

const handIn = async (
	models: ReturnType<typeof aModel>[],
	contract = "export declare const total: (a: number, b: number) => number;",
	there: Readonly<Record<string, string>> = {},
) => {
	const tries: TestTry[] = [];
	const repoRoot = aRepo();
	for (const [path, text] of Object.entries(there))
		putFile(repoRoot, path, text);
	const result = await writtenByOneOf(models, {
		file,
		list: {
			contracts: new Map([["src/total.ts", contract]]),
			language: "",
			files: new Map([[file, listed]]),
		},
		repoRoot,
		repoFiles: async () => [],
		check: async () => ({ passed: true }),
		runTests: async () => [{ name: "Adds two times", state: "failed" }],
		testText: typescriptTestText,
		onTry: (record) => tries.push(record),
	});
	return { result, tries, repoRoot };
};

it("takes a test whose name differs only in its capitals", () => {
	expect(typescriptTestText.faults(listed, written("adds two times"))).toEqual(
		[],
	);
});

it("knows a test that ran under a name with other capitals", () => {
	expect(
		runFaults(listed.tests, [{ name: "adds two times", state: "failed" }]),
	).toEqual([]);
});

it("takes a test that reaches the file it judges through a helper", () => {
	const text = written("Adds two times").replace(
		"../src/total.ts",
		"./helper.ts",
	);
	expect(typescriptTestText.faults(listed, text)).toEqual([]);
});

it.each([
	[
		"a function on one line",
		"export declare const total: (a: number, b: number) => number;",
		"export const total: (a: number, b: number) => number = undefined as never;",
	],
	[
		"a type over many lines, with more after it",
		"export declare const total: (props: {\n\ta: number;\n\tb: () => void;\n}) => number;\n\n/** Next. */\nexport declare const other: string;\n",
		"export const total: (props: {\n\ta: number;\n\tb: () => void;\n}) => number = undefined as never;\n\n/** Next. */\nexport const other: string = undefined as never;\n",
	],
	[
		"a file with nothing declared",
		"export const A = { b: 1 } as const;\n",
		"export const A = { b: 1 } as const;\n",
	],
])(
	"gives a stand-in values that can be imported, for %s",
	(_, contract, standIn) => {
		expect(typescriptTestText.standIn?.("src/total.ts", contract)).toBe(
			standIn,
		);
	},
);

it("puts the stand-in in place, and not the bare contract", async () => {
	const { repoRoot } = await handIn([aModel(reply("Adds two times"))]);
	expect(readFileSync(join(repoRoot, "src/total.ts"), "utf8")).toContain(
		"= undefined as never;",
	);
});

it("tells of every try at a test file, and why it was refused", async () => {
	const good = reply("Adds two times");
	const { tries } = await handIn([
		aModel("no", "no", "no"),
		aModel(reply("Something else"), good),
	]);
	expect(
		tries.map(({ writer, attempt, faults }) => [writer, attempt, faults[0]]),
	).toEqual([
		[0, 1, "Reply is not valid JSON"],
		[0, 2, "Reply is not valid JSON"],
		[0, 3, "Reply is not valid JSON"],
		[1, 1, 'No test is called "Adds two times"'],
		[1, 2, undefined],
	]);
});

it("tells of a model that gave no answer", async () => {
	const { tries } = await handIn([aModel()]);
	expect(tries).toEqual([
		{
			file,
			writer: 0,
			attempt: 1,
			faults: ["The model has no more replies"],
		},
	]);
});

it.each([
	[
		"a stand-in that an earlier run left",
		"export declare const total: (a: number, b: number) => number;\n",
		/= undefined as never/,
	],
	["work that is there already", "export const total = () => 3;\n", /=> 3/],
])("knows %s for what it is", async (_, left, now) => {
	const { repoRoot } = await handIn(
		[aModel(reply("Adds two times"))],
		undefined,
		{ "src/total.ts": left },
	);
	expect(readFileSync(join(repoRoot, "src/total.ts"), "utf8")).toMatch(now);
});
