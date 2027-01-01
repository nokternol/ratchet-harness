import { mkdtempSync, rmSync, statSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as disk from "../../src/disk/index.ts";

/** The only tests that touch the real disk through this module. Each works under its own name in one sandbox. */
let sandbox = "";
const at = (path: string): string => join(sandbox, path);
const modeOf = (path: string): string =>
	(statSync(at(path)).mode & 0o777).toString(8);

beforeAll(() => {
	sandbox = mkdtempSync(join(tmpdir(), "ratchet-disk-"));
});
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

it("gives back what it put, and makes the folders on the way", () => {
	disk.putText(at("put/in/a.txt"), "é\n");
	expect(disk.textIn(at("put/in/a.txt"))).toBe("é\n");
});

it("gives nothing for what is not there", () => {
	expect([
		disk.textIn(at("none")),
		disk.linkAt(at("none")),
		disk.isThere(at("none")),
		disk.isFile(at("none")),
		disk.namesIn(at("none")),
		disk.filesUnder(at("none")),
	]).toEqual([undefined, undefined, false, false, [], []]);
});

it("does not take a folder for an empty file", () => {
	disk.putText(at("folder/a"), "");
	expect(() => disk.textIn(at("folder"))).toThrow("EISDIR");
	expect([disk.isThere(at("folder")), disk.isFile(at("folder"))]).toEqual([
		...[true, false],
	]);
});

it("keeps a file that is there when told that it must be new", () => {
	disk.putText(at("new/a"), "first");
	expect(() => disk.putText(at("new/a"), "second", { isNew: true })).toThrow(
		"EEXIST",
	);
	expect(disk.textIn(at("new/a"))).toBe("first");
});

it("lets only the owner read what is private", () => {
	disk.putText(at("private/a"), "", { isPrivate: true });
	disk.addText(at("private/b"), "", { isPrivate: true });
	expect(["private", "private/a", "private/b"].map(modeOf)).toEqual([
		...["700", "600", "600"],
	]);
});

it("adds to the end of a file, and starts one that is not there", () => {
	disk.addText(at("add/a"), "one\n");
	disk.addText(at("add/a"), "two\n");
	expect(disk.textIn(at("add/a"))).toBe("one\ntwo\n");
});

it("moves and takes away a folder with all that is in it", () => {
	disk.putText(at("from/a"), "one");
	disk.move(at("from"), at("to"));
	expect([disk.isThere(at("from")), disk.textIn(at("to/a"))]).toEqual([
		...[false, "one"],
	]);
	disk.remove(at("to"));
	disk.remove(at("to"));
	expect(disk.isThere(at("to"))).toBe(false);
});

it("lists files at any depth, and a link as itself", () => {
	disk.putText(at("list/a"), "");
	disk.putText(at("list/in/b"), "");
	symlinkSync("in", at("list/link"));
	expect([...disk.filesUnder(at("list"))].sort()).toEqual([
		...["a", "in/b", "link"],
	]);
	expect(disk.linkAt(at("list/link"))).toBe("in");
	expect(disk.realPath(at("list/link"))).toBe(disk.realPath(at("list/in")));
});

it("never gives the same fresh folder twice", () => {
	const [one, two] = [1, 2].map(() => disk.freshFolder("x-", at("fresh")));
	expect(one).not.toBe(two);
	expect(disk.namesIn(one ?? "")).toEqual([]);
});
