import { existsSync, mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { TestRun } from "../../src/core/index.ts";
import { typescriptTestText } from "../../src/packs/typescript/test-text.ts";
import { closeGaps } from "../../src/test-writer/index.ts";
import { aModel } from "../support/a-model.ts";
import { aPacket } from "../support/a-packet.ts";
import { aSlice } from "../support/a-plan.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const EXPECTATION = "expect(login()).toBe(true)";
const GAP = {
	name: "lets a user in",
	from: "A user can  log in",
	given: "a user",
	expectation: EXPECTATION,
};
const written = JSON.stringify({
	content: `it("lets a user in", () => { ${EXPECTATION}; });`,
});

const closing = async ({
	gaps = [GAP],
	state = "passed",
	settled = [1],
	known = ["src/login.ts", "tests/login.spec.ts"],
	writes = [],
	linked = false,
}: {
	readonly gaps?: readonly (typeof GAP)[];
	readonly state?: TestRun["state"];
	readonly settled?: readonly number[];
	readonly known?: readonly string[];
	readonly writes?: readonly string[];
	/** The first test is a link to a private file. */
	readonly linked?: boolean;
} = {}) => {
	const root = aRepo();
	putFile(root, "src/login.ts", "export const login = () => true;\n");
	if (linked) {
		putFile(root, "private/login.spec.ts", "// a secret\n");
		mkdirSync(join(root, "tests"), { recursive: true });
		symlinkSync(
			join(root, "private/login.spec.ts"),
			join(root, "tests/login.spec.ts"),
		);
	} else putFile(root, "tests/login.spec.ts", "// the first tests\n");
	const slice = aSlice({ id: "login" });
	const judge = aModel(
		JSON.stringify({ tests: gaps }),
		JSON.stringify({ settled }),
	);
	const writer = aModel(written, written, written);
	const file = await closeGaps({
		judge,
		models: [writer],
		repoRoot: root,
		repoFiles: async () => known,
		testText: typescriptTestText,
		check: async () => ({ passed: true }),
		runTests: async () => [{ name: "lets a user in", state }],
	})(
		{
			...slice,
			alm: { ...slice.alm, acceptance_criteria: ["A user can log in."] },
			harness: {
				...slice.harness,
				allowed_write_globs: [...slice.harness.allowed_write_globs, ...writes],
			},
		},
		aPacket("m", { stage: "mutation" }),
		["tests/login.spec.ts"],
	);
	const left = existsSync(join(root, "tests/login.gaps.spec.ts"));
	return { file, left, judge, writer };
};

it("adds a test file beside the first", async () => {
	const { file, left } = await closing();
	expect({ file, left }).toEqual({
		file: "tests/login.gaps.spec.ts",
		left: true,
	});
});

it("adds no test whose words are not in the plan", async () => {
	const { file, writer } = await closing({
		gaps: [{ ...GAP, from: "A user sees a greeting" }],
	});
	expect({ file, asked: writer.asked.length }).toEqual({
		file: undefined,
		asked: 0,
	});
});

it("keeps a test that the finished code fails, as it shows a fault", async () => {
	const { file, left } = await closing({ state: "failed" });
	expect({ file, left }).toEqual({
		file: "tests/login.gaps.spec.ts",
		left: true,
	});
});

it("never shows the code to whoever says that the words settle a test", async () => {
	const { judge } = await closing();
	expect(judge.asked.map(({ user }) => user.includes("=> true;"))).toEqual([
		true,
		false,
	]);
});

it("adds no test that the words do not settle", async () => {
	const { file } = await closing({ settled: [] });
	expect(file).toBeUndefined();
});

it("takes no quote that would fit any plan", async () => {
	const { file } = await closing({ gaps: [{ ...GAP, from: " can " }] });
	expect(file).toBeUndefined();
});

it("sends nothing when git ignores a file it would show", async () => {
	const { judge } = await closing({ known: ["tests/login.spec.ts"] });
	expect(judge.asked).toEqual([]);
});

it("adds no test where the builder could change it", async () => {
	const { file, judge } = await closing({ writes: ["tests/**"] });
	expect({ file, asked: judge.asked.length }).toEqual({
		file: undefined,
		asked: 0,
	});
});

it("sends nothing that a link leads to", async () => {
	const { judge } = await closing({ linked: true });
	expect(judge.asked).toEqual([]);
});

it("takes no quote that stops inside a word", async () => {
	const { file } = await closing({ gaps: [{ ...GAP, from: "A user can lo" }] });
	expect(file).toBeUndefined();
});
