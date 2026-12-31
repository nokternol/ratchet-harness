import { expect, it } from "vitest";
import { readPlanFile } from "../../src/planning/read-plan-file.ts";

it("takes the ask and the plan apart", () => {
	const file = "# Ask\nTotal my times.\n\n# Plan\nParse them.";
	expect(readPlanFile(file)).toEqual({
		ok: true,
		ask: "Total my times.",
		plan: "# Plan\nParse them.",
	});
});

it("keeps what comes before the ask in the plan", () => {
	const file = "# Totals\nIntro\n## Ask\nTotal.\n## Steps\nParse.";
	expect(readPlanFile(file)).toMatchObject({
		plan: "# Totals\nIntro\n## Steps\nParse.",
	});
});

it("keeps smaller headings in the ask", () => {
	const file = "# Ask\nTotal.\n## Limits\nNo dates.\n# Plan\nParse.";
	expect(readPlanFile(file)).toMatchObject({
		ask: "Total.\n## Limits\nNo dates.",
	});
});

it.each(["```", "~~~"])(
	"does not end the ask at a # inside a code fence of %s",
	(fence) => {
		const file = `# Ask\nRun:\n${fence}\n# a comment\n${fence}\nThen stop.\n# Plan\nParse.`;
		expect(readPlanFile(file)).toMatchObject({
			ask: expect.stringMatching(/Then stop\.$/),
		});
	},
);

it("does not take a heading in a code fence for the ask", () => {
	const file = "# Plan\n```\n# Ask\nTotal.\n```\nParse.";
	expect(readPlanFile(file).ok).toBe(false);
});

it("finds the ask whatever its case", () => {
	const file = "## ASK  \nTotal.\n## Plan\nParse.";
	expect(readPlanFile(file).ok).toBe(true);
});

it("does not take a longer heading for the ask", () => {
	expect(readPlanFile("# Ask the user\nX\n# Plan\nY").ok).toBe(false);
});

it.each([
	["a file with no ask heading", "# Plan\nParse.", /ask/i],
	["two ask headings", "# Ask\nA.\n# Ask\nB.\n# Plan\nParse.", /ask/i],
	["an ask with no words", "# Ask\n\n# Plan\nParse.", /ask/i],
	["a plan with no words", "# Ask\nTotal.\n", /plan/i],
	["an empty file", "", /ask/i],
])("refuses %s", (_, file, word) => {
	expect(readPlanFile(file)).toEqual({
		ok: false,
		problem: expect.stringMatching(word),
	});
});

it.each([
	["a longer fence round a shorter one", "````", "```"],
	["the other kind of fence", "```", "~~~"],
	["a fence with a language after it", "```", "```sh"],
])("does not end a code block early at %s", (_, fence, inside) => {
	const file = `# Ask\nTotal.\n# Plan\n${fence}\n${inside}\n# Ask\n${fence}`;
	expect(readPlanFile(file)).toMatchObject({ ok: true, ask: "Total." });
});

it("does not take code within a line for a code block", () => {
	const file = "# Ask\n```a``` and b\n# Plan\nParse.";
	expect(readPlanFile(file)).toMatchObject({ ask: "```a``` and b" });
});

it("does not take a # within a line for a heading", () => {
	const file = "# Ask\nFix issue # Plan\n# Plan\nParse.";
	expect(readPlanFile(file)).toMatchObject({ ask: "Fix issue # Plan" });
});
