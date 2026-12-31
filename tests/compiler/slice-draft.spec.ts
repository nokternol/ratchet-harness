import { expect, it } from "vitest";
import { SliceDraftSchema } from "../../src/compiler/slice-draft.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	["mutation score", { mutation_threshold: 10 }],
	["number of tries", { max_ratchet_iterations: 10 }],
])("refuses a draft that sets its own %s", (_, own) => {
	const draft = aDraft();
	const { success } = SliceDraftSchema.safeParse({
		...draft,
		harness: { ...draft.harness, ...own },
	});
	expect(success).toBe(false);
});
