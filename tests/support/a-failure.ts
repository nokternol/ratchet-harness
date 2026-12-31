import {
	type FailureItem,
	FailureItemSchema,
} from "../../src/core/contracts.ts";

/** A valid failure: a type error on line 1 of src/login.ts, unless told otherwise. */
export const aFailure = (telling: Partial<FailureItem> = {}): FailureItem =>
	FailureItemSchema.parse({
		stage: "build",
		file: "src/login.ts",
		line: 1,
		code: "TS2322",
		message: "Type 'number' is not assignable to type 'string'.",
		...telling,
	});
