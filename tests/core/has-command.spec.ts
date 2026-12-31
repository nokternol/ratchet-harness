import { chmodSync, mkdirSync } from "node:fs";
import { delimiter, join } from "node:path";
import { expect, it } from "vitest";
import { hasCommand } from "../../src/core/has-command.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

/** Two folders to look in; the second holds "tool" with these rights. */
const folders = (mode?: number) => {
	const [first, second] = [aRepo(), aRepo()];
	if (mode !== undefined) {
		putFile(second, "tool", "#!/bin/sh\n");
		chmodSync(join(second, "tool"), mode);
	}
	return { second, path: [first, second].join(delimiter) };
};

it("finds a program in any folder of the path", () => {
	expect(hasCommand(folders(0o755).path)("tool")).toBe(true);
});

it("does not find what is not there", () => {
	expect(hasCommand(folders().path)("tool")).toBe(false);
});

it("does not take a file that cannot be run", () => {
	expect(hasCommand(folders(0o644).path)("tool")).toBe(false);
});

it("does not take a folder", () => {
	const { second, path } = folders();
	mkdirSync(join(second, "tool"));
	expect(hasCommand(path)("tool")).toBe(false);
});

it("does not look in a folder that is not named in full", () => {
	expect(hasCommand("node_modules/.bin")("biome")).toBe(false);
});
