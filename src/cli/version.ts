import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

/** The root of this package, from the source or from what is built. */
const ROOT = join(import.meta.dirname, "../..");

export const VERSION = z
	.object({ version: z.string() })
	.parse(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"))).version;

/** Below 0 when the first is older. */
export const compareVersions = (one: string, other: string): number => {
	const [a, b] = [one, other].map((each) => each.split(".").map(Number));
	for (const at of [0, 1, 2]) {
		const apart = (a?.[at] ?? 0) - (b?.[at] ?? 0);
		if (apart !== 0) return apart;
	}
	return 0;
};

/** What to say when a project was set up with another version than this one. */
export const mismatch = (project: string): string[] => {
	const apart = compareVersions(project, VERSION);
	if (apart === 0) return [];
	return [
		apart < 0
			? `This project was set up with ${project}. Bring it up to date first: ratchet init`
			: `This project was set up with ${project}, which is newer than the ratchet on this computer. Tell the owner, and run: ratchet update`,
	];
};

/** The parts of the list of changes that are newer than this version. */
export const changesSince = (
	version: string,
	file = join(ROOT, "CHANGELOG.md"),
): string[] => {
	if (compareVersions(version, VERSION) >= 0 || !existsSync(file)) return [];
	const newer = readFileSync(file, "utf8")
		.split(/^(?=## )/m)
		.filter((part) => {
			const [, about] = /^## (\d+\.\d+\.\d+)/.exec(part) ?? [];
			return about && compareVersions(about, version) > 0;
		});
	return newer.length > 0
		? [
				`\nThis project was set up with ${version}. Tell the owner what is new, and do what is under "On each computer" and "In each project":\n\n${newer.join("").trim()}\n`,
			]
		: [];
};
