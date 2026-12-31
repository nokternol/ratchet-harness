import { expect, it } from "vitest";
import {
	BrokenToolError,
	commandCheck,
	toolRunner,
} from "../../src/gates/index.ts";
import { aSetup } from "../support/a-gate.ts";
import { aRepo } from "../support/a-repo.ts";

const checking = (script: string, failure?: string, pending: string[] = []) =>
	commandCheck(
		aSetup({ runTool: toolRunner(5000), pendingOracles: pending }),
		"contracts",
		{ run: ["sh", "-c", script], ...(failure && { failure }) },
	).run(aRepo(), []);
const PATTERN = "^(?<file>[^:]+):(?<line>\\d+): (?<message>.+)$";

it("passes when the program ends well", async () => {
	expect(await checking("echo a.py:3: Bad", PATTERN)).toEqual({ passed: true });
});

it("finds the failures, though they are printed as errors", async () => {
	expect(
		await checking(
			"echo noise; echo 'src/a.py:3: Bad name' >&2; exit 1",
			PATTERN,
		),
	).toMatchObject({
		packet: {
			stage: "contracts",
			items: [
				{ file: "src/a.py", line: 3, code: "FAILED", message: "Bad name" },
			],
		},
	});
});

it.each([
	["there is no pattern", "echo Broken; exit 1", undefined, "Broken"],
	["no line fits it", "echo Broken; exit 1", PATTERN, "Broken"],
	["it prints nothing", "exit 1", PATTERN, "It printed nothing"],
])("shows the output as it is when %s", async (_, script, failure, message) => {
	expect(await checking(script, failure)).toMatchObject({
		packet: { items: [{ message }] },
	});
});

it("is told of tests that are not its business yet", async () => {
	const result = checking('echo "$RATCHET_PENDING_TESTS"; exit 1', undefined, [
		"tests/later.py",
	]);
	expect(await result).toMatchObject({
		packet: { items: [{ message: "tests/later.py" }] },
	});
});

it("does not blame the code for a program that is not there", async () => {
	await expect(checking("no-such-program")).rejects.toThrow(BrokenToolError);
});
