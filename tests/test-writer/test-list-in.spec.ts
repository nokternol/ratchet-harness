import { expect, it } from "vitest";
import { testListIn } from "../../src/test-writer/test-list-in.ts";

it("lists nothing for a plan that only has a Tests heading of its own", () => {
	expect(testListIn("## Tests\n\n### Login\n\nTry a wrong password.")).toEqual({
		ok: true,
		value: { contracts: new Map(), language: "", files: new Map() },
	});
});

it("names the faults of a plan that says what a test file judges", () => {
	const plan = "## Tests\n\n### tests/a.spec.ts\n\nJudges: src/a.ts\n";
	expect(testListIn(plan).ok).toBe(false);
});
