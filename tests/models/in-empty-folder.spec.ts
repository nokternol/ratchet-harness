import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { inEmptyFolder } from "../../src/models/in-empty-folder.ts";

it("starts empty", async () => {
	expect(await inEmptyFolder(async (folder) => readdirSync(folder))).toEqual(
		[],
	);
});

it("is gone once the work is done", async () => {
	const folder = await inEmptyFolder(async (path) => {
		writeFileSync(join(path, "left.txt"), "left");
		return path;
	});
	expect(existsSync(folder)).toBe(false);
});

it("is gone when the work fails", async () => {
	let folder = "";
	await inEmptyFolder(async (path) => {
		folder = path;
		throw new Error("it broke");
	}).catch(() => {});
	expect(existsSync(folder)).toBe(false);
});

it("passes on why the work failed", async () => {
	const work = inEmptyFolder(async () => {
		throw new Error("it broke");
	});
	await expect(work).rejects.toThrow("it broke");
});
