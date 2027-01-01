import {
	existsSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { layOutCopy } from "../../src/diagnostics/index.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const aCopy = (...given: Parameters<typeof layOutCopy>): string => {
	const copy = layOutCopy(...given);
	onTestFinished(() => rmSync(copy, { recursive: true, force: true }));
	return copy;
};

it("copies the project without the files named, and never copies a package", () => {
	const root = aRepo();
	for (const file of ["package.json", "app/a.ts", "app/built.ts"])
		putFile(root, file, "x");
	putFile(root, "node_modules/outside/index.js", "x");
	putFile(root, "node_modules/@own/.keep", "x");
	symlinkSync(join(root, "app"), join(root, "node_modules/@own/app"));
	const copy = aCopy(
		root,
		["package.json", "app/a.ts", "app/built.ts"],
		["app/built.ts"],
	);
	putFile(copy, "app/new.ts", "x");
	expect({
		app: readdirSync(join(copy, "app")).sort(),
		own: readdirSync(join(copy, "node_modules/@own/app")).sort(),
		outside: existsSync(join(copy, "node_modules/outside/index.js")),
		project: existsSync(join(root, "app/new.ts")),
	}).toEqual({
		app: ["a.ts", "new.ts"],
		own: ["a.ts", "new.ts"],
		outside: true,
		project: false,
	});
});

it("keeps a link to a folder as a link", () => {
	const root = aRepo();
	putFile(root, "courses/one.json", "{}");
	symlinkSync("courses", join(root, "shelf"));
	const copy = aCopy(root, ["courses/one.json", "shelf"], []);
	expect(readlinkSync(join(copy, "shelf"))).toBe("courses");
});

it("shares the commands that packages bring, and no tool's cache", () => {
	const root = aRepo();
	putFile(root, "node_modules/.bin/tool", "x");
	putFile(root, "node_modules/.cache/tool/state", "x");
	const copy = aCopy(root, [], []);
	putFile(copy, "node_modules/.cache/tool/state", "changed");
	expect({
		commands: readdirSync(join(copy, "node_modules/.bin")),
		state: readFileSync(join(root, "node_modules/.cache/tool/state"), "utf8"),
	}).toEqual({ commands: ["tool"], state: "x" });
});
