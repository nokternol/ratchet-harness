import { expect, it } from "vitest";
import { mutationScore } from "../../src/packs/typescript/mutation-score.ts";
import { aMutant } from "../support/a-gate.ts";

it.each([
	{ statuses: ["Killed", "Timeout", "Survived", "NoCoverage"], score: 50 },
	{ statuses: ["Killed", "CompileError", "Ignored"], score: 100 },
	{ statuses: ["Survived"], score: 0 },
	{ statuses: [], score: 100 },
])("scores $statuses as $score", ({ statuses, score }) => {
	const files = Object.fromEntries(
		statuses.map((status, index) => [
			`src/${index}.ts`,
			{ mutants: [aMutant({ status })] },
		]),
	);
	expect(mutationScore({ files })).toBe(score);
});
