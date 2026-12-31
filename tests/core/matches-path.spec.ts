import { expect, it } from "vitest";
import { matchesPath } from "../../src/core/matches-path.ts";

it.each([
	["package.json", "**/package.json"],
	[".tools/package.json", "**/package.json"],
	["a/.b/package.json", "**/package.json"],
	[".github/workflows/ci.yml", ".github/**"],
	[".github/.hidden/ci.yml", ".github/**"],
	["tests/.login.spec.ts", "tests/*.ts"],
	["src/login.ts", "src/login.ts"],
	["config/ci.yml", "config/*.{json,yml}"],
	[".tools/.npmrc", "**/{.npmrc,.env}"],
	["src/a1.ts", "src/a?.ts"],
])("%s matches %s", (path, glob) => {
	expect(matchesPath(path, glob)).toBe(true);
});

it.each([
	["src/a/login.ts", "src/*.ts"],
	["src/package.jsonc", "**/package.json"],
	["github/ci.yml", ".github/**"],
	["src/xlogin.ts", "src/.login.ts"],
])("%s does not match %s", (path, glob) => {
	expect(matchesPath(path, glob)).toBe(false);
});
