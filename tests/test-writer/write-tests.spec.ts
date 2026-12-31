import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { TestRun } from "../../src/core/contracts.ts";
import type { ListedFile } from "../../src/core/index.ts";
import { BrokenToolError, type GateResult } from "../../src/gates/index.ts";
import { typescriptTestText } from "../../src/packs/typescript/test-text.ts";
import type { TestList } from "../../src/test-writer/test-writer-types.ts";
import { writeTests } from "../../src/test-writer/write-tests.ts";
import { aModel } from "../support/a-model.ts";
import { aPacket } from "../support/a-packet.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const file = "tests/history.spec.ts";
const contract = "src/history.ts";
const faithful = `import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { total, saveTotal } from "../../src/history.ts";
import { aFile } from "../support/a-file.ts";

it("adds lengths of time", () => {
	expect(total(["1h30m", "30m"])).toBe(120);
});

it("leaves a damaged history as it was", () => {
	const file = aFile("not a history");
	try { saveTotal(file, 90); } catch {}
	expect(readFileSync(file, "utf8")).toBe("not a history");
});
`;
const listed: ListedFile = {
	judges: [contract],
	tests: [
		{
			name: "adds lengths of time",
			entry:
				'Protects: the owner can trust a total.\nGiven: nothing else\nThen: expect(total(["1h30m", "30m"])).toBe(120)\nCatches: hours read as minutes.',
			assertion: 'expect(total(["1h30m", "30m"])).toBe(120)',
			passesAlready: false,
		},
		{
			name: "leaves a damaged history as it was",
			entry:
				'Protects: a history that could be mended is never wiped.\nGiven: file holds "not a history", then saveTotal of 90, whose error is ignored\nThen: expect(readFileSync(file, "utf8")).toBe("not a history")\nCatches: starting again over a damaged file.\nPasses already: nothing has touched the file.',
			assertion: 'expect(readFileSync(file, "utf8")).toBe("not a history")',
			passesAlready: true,
		},
	],
};
const list: TestList = {
	contracts: new Map([
		[
			contract,
			`/** Adds up lengths of time, such as "1h30m". */\nexport declare const total: (times: readonly string[]) => number;\n/** Adds a total to the history file. */\nexport declare const saveTotal: (file: string, minutes: number) => void;`,
		],
	]),
	language:
		"aFile(text?: string): string gives the path of a temporary file holding the text, or of no file when there is none. New: put it in the test file.",
	files: new Map([[file, listed]]),
};
const check = async (): Promise<GateResult> => ({ passed: true });
const runTests = async (): Promise<TestRun[]> => [
	{ name: "adds lengths of time", state: "failed" },
	{ name: "leaves a damaged history as it was", state: "passed" },
];
const handIn = async (
	root: string,
	model: ReturnType<typeof aModel>,
	overrides: Partial<Parameters<typeof writeTests>[0]> = {},
) =>
	writeTests({
		file,
		list,
		model,
		repoRoot: root,
		repoFiles: async () => ["tests/support/a-clock.ts"],
		check,
		runTests,
		testText: typescriptTestText,
		...overrides,
	});

it("writes the listed test file", async () => {
	const root = aRepo();
	const model = aModel(JSON.stringify({ content: faithful }));
	await handIn(root, model);
	expect(readFileSync(join(root, file), "utf8")).toBe(faithful);
});

it("shows the model the contract, the test language and the entries", async () => {
	const root = aRepo();
	const model = aModel(JSON.stringify({ content: faithful }));
	await handIn(root, model);
	const told = model.asked[0]?.user ?? "";
	const missing = [
		"export declare const total",
		"aFile(text?",
		"tests/support/a-clock.ts",
		"adds lengths of time",
		"leaves a damaged history as it was",
	].filter((part) => !told.includes(part));
	expect(missing).toEqual([]);
});

it("sends a fault back to the same model", async () => {
	const root = aRepo();
	const wrong = faithful.replace("toBe(120)", "toBe(121)");
	const model = aModel(
		JSON.stringify({ content: wrong }),
		JSON.stringify({ content: faithful }),
	);
	await handIn(root, model);
	expect(model.asked[1]?.user).toEqual(
		expect.stringMatching(/121[\s\S]*toBe\(120\)/),
	);
});

it("sends back a failed type check", async () => {
	const root = aRepo();
	const model = aModel(
		JSON.stringify({ content: faithful }),
		JSON.stringify({ content: faithful }),
	);
	let calls = 0;
	await handIn(root, model, {
		check: async (files) =>
			files.includes(file) && ++calls === 1
				? { passed: false, packet: aPacket("TS2345") }
				: { passed: true },
	});
	expect(model.asked[1]?.user).toEqual(expect.stringContaining("TS2345"));
});

it("sends back a test that passes with nothing built", async () => {
	const root = aRepo();
	const model = aModel(
		JSON.stringify({ content: faithful }),
		JSON.stringify({ content: faithful }),
	);
	let calls = 0;
	await handIn(root, model, {
		runTests: async () =>
			++calls === 1
				? [{ name: "adds lengths of time", state: "passed" }]
				: await runTests(),
	});
	expect(model.asked).toHaveLength(2);
});

it("stops after three tries", async () => {
	const root = aRepo();
	const wrong = faithful.replace("toBe(120)", "toBe(121)");
	const model = aModel(
		...Array.from({ length: 3 }, () => JSON.stringify({ content: wrong })),
	);
	const result = await handIn(root, model);
	expect(result).toEqual({
		ok: false,
		problem: expect.stringContaining("toBe(120)"),
	});
});

it("leaves no test file of its own when it stops", async () => {
	const root = aRepo();
	const wrong = faithful.replace("toBe(120)", "toBe(121)");
	const model = aModel(
		...Array.from({ length: 3 }, () => JSON.stringify({ content: wrong })),
	);
	await handIn(root, model);
	expect(existsSync(join(root, file))).toBe(false);
});

it("never overwrites code that is there", async () => {
	const root = aRepo();
	putFile(root, contract, "real");
	const model = aModel(JSON.stringify({ content: faithful }));
	await handIn(root, model);
	expect(readFileSync(join(root, contract), "utf8")).toBe("real");
});

it("accepts a file that is there and matches", async () => {
	const root = aRepo();
	putFile(root, file, faithful);
	const model = aModel();
	const result = await handIn(root, model);
	expect(result).toEqual({ ok: true });
});

it("refuses a file that is there and does not match", async () => {
	const root = aRepo();
	const wrong = faithful.replace("toBe(120)", "toBe(121)");
	putFile(root, file, wrong);
	const model = aModel();
	const result = await handIn(root, model);
	expect({ result, text: readFileSync(join(root, file), "utf8") }).toEqual({
		result: { ok: false, problem: expect.stringContaining(file) },
		text: wrong,
	});
});

it("takes a file that came with a few words", async () => {
	const root = aRepo();
	const reply = `Here it is:\n${JSON.stringify({ content: faithful })}`;
	expect(await handIn(root, aModel(reply))).toEqual({ ok: true });
});

it("sends back a test file that does not load", async () => {
	const reply = JSON.stringify({ content: faithful });
	const model = aModel(reply, reply);
	let runs = 0;
	await handIn(aRepo(), model, {
		runTests: async () => {
			runs += 1;
			if (runs === 1) throw new BrokenToolError("vitest", "it did not load");
			return runTests();
		},
	});
	expect(model.asked[1]?.user).toContain("it did not load");
});

it("leaves alone a file that the owner makes while the model writes", async () => {
	const root = aRepo();
	const model = {
		complete: async () => {
			putFile(root, file, "the owner's own");
			return JSON.stringify({ content: faithful });
		},
	};
	await writeTests({
		file,
		list,
		model,
		repoRoot: root,
		repoFiles: async () => [],
		check,
		runTests,
	}).catch(() => undefined);
	expect(readFileSync(join(root, file), "utf8")).toBe("the owner's own");
});

it("takes its file away when a check breaks", async () => {
	const root = aRepo();
	const broken = async (): Promise<never> => {
		throw new Error("no such tool");
	};
	const model = aModel(JSON.stringify({ content: faithful }));
	await handIn(root, model, { check: broken }).catch(() => undefined);
	expect(existsSync(join(root, file))).toBe(false);
});

it("checks the contract files on their own before any model is asked", async () => {
	const checked: (readonly string[])[] = [];
	await handIn(aRepo(), aModel(JSON.stringify({ content: faithful })), {
		check: async (files) => {
			checked.push(files);
			return { passed: true };
		},
	});
	expect(checked).toEqual([[contract], [file]]);
});

it("stops at a faulty contract, which no test can mend", async () => {
	const root = aRepo();
	const model = aModel();
	const written = await handIn(root, model, {
		check: async () => ({ passed: false, packet: aPacket("TS2304") }),
	});
	expect({
		written,
		asked: model.asked.length,
		left: existsSync(join(root, contract)),
	}).toEqual({
		written: {
			ok: false,
			problem: expect.stringMatching(/plan's contract/),
			isPlans: true,
		},
		asked: 0,
		left: false,
	});
});

it("sends back a test that never uses the file it judges", async () => {
	const own = faithful.replace(
		'import { total, saveTotal } from "../../src/history.ts";',
		"const total = () => 120;\nconst saveTotal = () => {};",
	);
	const reply = (content: string) => JSON.stringify({ content });
	const model = aModel(reply(own), reply(faithful));
	await handIn(aRepo(), model);
	expect(model.asked[1]?.user).toContain("never uses src/history.ts");
});

it("carries on after a run that stopped once this file's code was built", async () => {
	const root = aRepo();
	putFile(root, file, faithful);
	const built = async (): Promise<TestRun[]> =>
		listed.tests.map(({ name }) => ({ name, state: "passed" }));
	expect(await handIn(root, aModel(), { runTests: built })).toEqual({
		ok: true,
	});
});
