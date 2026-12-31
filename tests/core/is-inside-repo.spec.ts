import { expect, it } from "vitest";
import { isInsideRepo } from "../../src/core/is-inside-repo.ts";

it.each([
	{ path: "src/login.ts", isInside: true },
	{ path: "src/**/*.ts", isInside: true },
	{ path: ".github/ci.yml", isInside: true },
	{ path: "src/[...slug].tsx", isInside: true },
	{ path: "/etc/passwd", isInside: false },
	{ path: "../other/a.ts", isInside: false },
	{ path: "..", isInside: false },
	{ path: ".", isInside: false },
	{ path: "src/../../a.ts", isInside: false },
	{ path: "src/../tests/a.ts", isInside: false },
	{ path: "./tests/a.ts", isInside: false },
	{ path: "src//a.ts", isInside: false },
	{ path: "src\\a.ts", isInside: false },
])(
	"says whether $path is a plain path inside the repo",
	({ path, isInside }) => {
		expect(isInsideRepo(path)).toBe(isInside);
	},
);
