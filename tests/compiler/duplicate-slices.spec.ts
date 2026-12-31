import { expect, it } from "vitest";
import { duplicateSlices } from "../../src/compiler/duplicate-slices.ts";
import { aDraft } from "../support/a-draft.ts";

it.each([
	{ ids: ["login", "logout"], repeated: [] },
	{ ids: ["login", "logout", "login"], repeated: ["login"] },
	{ ids: ["login", "login", "login"], repeated: ["login"] },
])("names each repeated slice once: $ids", ({ ids, repeated }) => {
	expect(duplicateSlices(ids.map((id) => aDraft({ id })))).toEqual(
		repeated.map((slice) => ({ kind: "DUPLICATE_SLICE", slice })),
	);
});
