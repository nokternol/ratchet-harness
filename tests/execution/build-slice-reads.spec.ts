import { expect, it } from "vitest";
import { buildSlice } from "../../src/execution/build-slice.ts";
import { aBuild, FAILED, PASSED } from "../support/a-build.ts";
import { aSandbox } from "../support/a-sandbox.ts";

/** What the first model is told when its test holds this text. */
const toldFor = async (
	test: string,
	files: Readonly<Record<string, string>>,
	typesShown: string[] = [],
) => {
	const { build, worked } = aBuild({ checks: [FAILED("a"), PASSED] });
	await buildSlice({
		...build,
		sandbox: aSandbox({ files: { "tests/login.spec.ts": test, ...files } }),
		curator: { curate: async () => ({ paths: typesShown, formatted: "" }) },
	});
	return worked[0]?.work;
};

it.each([
	["its own folder", '"../fixtures/plan.md"'],
	["the project's root", "'fixtures/plan.md'"],
])("shows a file that a test names from %s", async (_, named) => {
	const files = { "fixtures/plan.md": "the sample plan" };
	expect(await toldFor(`readFileSync(${named})`, files)).toContain(
		"# Current contents: fixtures/plan.md\nthe sample plan",
	);
});

it("does not show a file that git ignores", async () => {
	const files = { ".env": "a secret" };
	expect(await toldFor('read(".env")', files)).not.toContain("a secret");
});

it("does not show the code of a file whose types are shown", async () => {
	const files = { "src/money.ts": "the money code" };
	expect(
		await toldFor('from "../src/money.ts"', files, ["src/money.ts"]),
	).not.toContain("the money code");
});

it("leaves out only the files that there is no room for", async () => {
	const files = { "long.md": "x".repeat(12_001), "short.md": "the short one" };
	const told = await toldFor('"/long.md" "long.md" "short.md"', files);
	expect(told?.replace(/x{2,}/, "too long")).toMatch(
		/^(?!.*too long)[\s\S]*the short one/,
	);
});
