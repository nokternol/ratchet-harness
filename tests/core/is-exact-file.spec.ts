import { expect, it } from "vitest";
import { isExactFile } from "../../src/core/is-exact-file.ts";

it.each([
	{ path: "tests/login.spec.ts", isExact: true },
	{ path: "tests/[id].spec.ts", isExact: true },
	{ path: "tests/*.spec.ts", isExact: false },
	{ path: "tests/login.spec.t?", isExact: false },
	{ path: "tests/{a,b}.spec.ts", isExact: false },
	{ path: "tests/", isExact: false },
])("says whether $path names one file", ({ path, isExact }) => {
	expect(isExactFile(path)).toBe(isExact);
});
