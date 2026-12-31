import { join } from "node:path";
import { expect, it } from "vitest";
import { findStryker } from "../../src/packs/typescript/find-stryker.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const BIN = "node_modules/.bin/stryker";
const SHARED = `.local/share/stryker/${BIN}`;

/** Where Stryker is found, for a project with this TypeScript. */
const found = (version: string, own: boolean, shared: boolean) => {
	const root = aRepo();
	const home = aRepo();
	putFile(
		root,
		"node_modules/typescript/package.json",
		JSON.stringify({ version }),
	);
	if (own) putFile(root, BIN, "");
	if (shared) putFile(home, SHARED, "");
	const names = new Map([
		[join(root, BIN), "the project's"],
		[join(home, SHARED), "the shared one"],
	]);
	const tool = findStryker(root, home);
	return tool && names.get(tool);
};

it.each([
	["5.9.3", true, true, "the project's"],
	["7.1.2", true, true, "the shared one"],
	["5.9.3", false, true, "the shared one"],
	["7.1.2", true, false, undefined],
])(
	"with TypeScript %s, own copy %s and shared copy %s, uses %s",
	(version, own, shared, expected) => {
		expect(found(version, own, shared)).toBe(expected);
	},
);
