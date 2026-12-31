import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const BIN = "node_modules/.bin/stryker";
const PackageSchema = z.object({ version: z.string() });

/** Stryker rewrites tsconfig files with the TypeScript beside it, and crashes on 7 and later, which have no such library. */
const hasTypeScriptItCanUse = (repoRoot: string): boolean => {
	const file = join(repoRoot, "node_modules/typescript/package.json");
	if (!existsSync(file)) return true;
	const { version } = PackageSchema.parse(
		JSON.parse(readFileSync(file, "utf8")),
	);
	return Number.parseInt(version, 10) < 7;
};

/** The project's own Stryker when it can run there, or else the user's shared one, which keeps an older TypeScript beside it. */
export const findStryker = (
	repoRoot: string,
	home = homedir(),
): string | undefined => {
	const own = join(repoRoot, BIN);
	if (existsSync(own) && hasTypeScriptItCanUse(repoRoot)) return own;
	const shared = join(home, ".local/share/stryker", BIN);
	return existsSync(shared) ? shared : undefined;
};
