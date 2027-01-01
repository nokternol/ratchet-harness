import { expect, it, vi } from "vitest";
import { projectKey } from "../../src/gates/project-key.ts";
import { contentHashes } from "../../src/git/index.ts";
import { gitKnows } from "../support/a-git-answer.ts";

vi.mock("../../src/git/index.ts");

const files = { "src/a.ts": "one", "src/b.ts": "two" };
const keyOf = (
	holds: Readonly<Record<string, string>>,
	{
		gone = [],
		settings = {},
		leaveOut = [],
	}: {
		readonly gone?: readonly string[];
		readonly settings?: unknown;
		readonly leaveOut?: readonly string[];
	} = {},
) => {
	gitKnows(holds, gone);
	return projectKey(
		async () => ({ exitCode: 0, stdout: "" }),
		"/project",
		settings,
		leaveOut,
	);
};

it("is the same for the same files, in any order", async () => {
	const turned = { "src/b.ts": "two", "src/a.ts": "one" };
	expect(await keyOf(files)).toBe(await keyOf(turned));
});

it.each([
	["a file is edited", { ...files, "src/a.ts": "two" }, {}],
	["a file is added", { ...files, "src/c.ts": "" }, {}],
	["a new file is gone", { "src/b.ts": "two" }, {}],
	["a tracked file is gone", { "src/b.ts": "two" }, { gone: ["src/a.ts"] }],
	["a setting changes", files, { settings: { scope: "all" } }],
])("changes when %s", async (_, holds, more) => {
	expect(await keyOf(holds, more)).not.toBe(await keyOf(files));
});

it("changes when a file is edited after another has gone", async () => {
	const gone = ["src/a.ts"];
	expect(await keyOf({ "src/b.ts": "three" }, { gone })).not.toBe(
		await keyOf({ "src/b.ts": "two" }, { gone }),
	);
});

it("stays the same when a file that decides nothing changes", async () => {
	const leaveOut = ["src/b.ts"];
	expect(await keyOf({ ...files, "src/b.ts": "new" }, { leaveOut })).toBe(
		await keyOf(files, { leaveOut }),
	);
});

it("asks for the hashes of all the files at once", async () => {
	vi.mocked(contentHashes).mockClear();
	await keyOf(files);
	expect(contentHashes).toHaveBeenCalledTimes(1);
});
