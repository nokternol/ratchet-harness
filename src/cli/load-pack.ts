import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { type LanguagePack, PACK_FILE } from "../core/index.ts";
import type { GatesFor } from "../gates/index.ts";
import { typescriptPack } from "../packs/index.ts";
import {
	commandPack,
	type ProjectSettings,
	readSettings,
	withSettings,
} from "./project-settings.ts";

/** How a project says what its checks are. The agent works out the commands, as every language and project has its own. */
export const SETTINGS_FORM = `Find out how this project is built, linted and tested, from its own scripts, CI and docs, and agree it with the owner. Then write ratchet.json, with each command as a list of words:
{
  "checks": {
    "build": { "run": ["<program>", "<argument>"] },
    "lint": { "run": ["<program>", "<argument>"] },
    "test": { "run": ["<program>", "<argument>"], "runOne": ["<program>", "{file}"] }
  }
}
Only test is needed. runOne runs one test file, and must fail when a test in it fails.`;

const NOT_KNOWN = `The harness does not know this project's checks yet. ${SETTINGS_FORM}`;

/** What building needs of a project's own pack, besides the gates that checking needs. */
const PackSchema = z.object({
	id: z.string(),
	oneWayDoorGlobs: z.array(z.string()),
	curator: z.object({ curate: z.function() }),
});
export const isLanguagePack = (
	pack: Pick<LanguagePack, "gates">,
): pack is LanguagePack => PackSchema.safeParse(pack).success;

const isGatesFor = (value: unknown): value is GatesFor =>
	typeof value === "function";

const ownPack = async (path: string): Promise<GatesFor> => {
	const config: unknown = await import(pathToFileURL(path).href);
	if (
		typeof config !== "object" ||
		config === null ||
		!("default" in config) ||
		!isGatesFor(config.default)
	) {
		throw new Error("ratchet.config.ts must export a function by default");
	}
	return config.default;
};

const packIn = async (
	repoRoot: string,
	settings: ProjectSettings | undefined,
): Promise<GatesFor> => {
	const path = join(repoRoot, PACK_FILE);
	if (existsSync(path)) return ownPack(path);
	if (existsSync(join(repoRoot, "tsconfig.json"))) return typescriptPack;
	if (settings?.checks.test) return () => commandPack;
	throw new Error(NOT_KNOWN);
};

/** The project's checks: its own pack, or the one for its language, with what its settings say laid over it. */
export const loadPack = async (repoRoot: string): Promise<GatesFor> => {
	const settings = readSettings(repoRoot);
	const pack = await packIn(repoRoot, settings);
	return settings
		? (setup) => withSettings(pack(setup), settings, setup)
		: pack;
};
