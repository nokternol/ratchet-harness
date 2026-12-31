import { chmodSync } from "node:fs";
import { delimiter, join } from "node:path";
import { expect, it } from "vitest";
import { installedModels } from "../../src/models/installed-models.ts";
import { aRepo, putFile } from "../support/a-repo.ts";

const folderWith = (...programs: readonly string[]): string => {
	const folder = aRepo();
	for (const program of programs) {
		putFile(folder, program, "");
		chmodSync(join(folder, program), 0o755);
	}
	return folder;
};

it("lists each one that is there, for any grade", () => {
	expect(installedModels(folderWith("claude"))).toEqual([
		{ via: "claude", name: "claude", starts: "T3_ARCHITECTURAL" },
	]);
});

it("looks in every folder", () => {
	const path = [folderWith("agy"), folderWith("codex", "claude")];
	expect(installedModels(path.join(delimiter)).map(({ name }) => name)).toEqual(
		["claude", "codex", "agy"],
	);
});

it("leaves out a file that cannot be run", () => {
	const folder = aRepo();
	putFile(folder, "claude", "");
	expect(installedModels(folder)).toEqual([]);
});

it("lists none when none is there", () => {
	expect(installedModels(folderWith("node"))).toEqual([]);
});

it("reaches each one by its own command, for any grade", () => {
	const all = installedModels(folderWith("claude", "codex", "agy"));
	expect(all).toEqual(
		["claude", "codex", "agy"].map((name) => ({
			via: name,
			name,
			starts: "T3_ARCHITECTURAL",
		})),
	);
});
