import { join } from "node:path";
import { z } from "zod";
import { putText, textIn } from "../disk/index.ts";
import type { Place } from "./command-types.ts";
import { readSettings } from "./project-settings.ts";
import { newest } from "./update.ts";
import { compareVersions, VERSION } from "./version.ts";

const A_DAY = 24 * 60 * 60 * 1000;
const LookSchema = z.object({ at: z.number(), latest: z.string().optional() });

const lastLook = (file: string): z.infer<typeof LookSchema> => {
	try {
		return LookSchema.parse(JSON.parse(textIn(file) ?? ""));
	} catch {
		return { at: 0 };
	}
};

/** Says when a newer version is out. It asks at most once a day, sends nothing about anyone, and never holds up the work. */
export const newerVersion = async ({
	repoRoot,
	cacheFolder,
	releases,
}: Place): Promise<string> => {
	if (!releases || readSettings(repoRoot)?.updates === false) return "";
	const file = join(cacheFolder, "newest.json");
	const last = lastLook(file);
	let { latest } = last;
	if (Date.now() - last.at > A_DAY) {
		latest = await newest(releases, 2_000);
		putText(file, JSON.stringify({ at: Date.now(), latest }));
	}
	return latest && compareVersions(latest, VERSION) > 0
		? `\n\nratchet ${latest} is out, and this is ${VERSION}. Tell the owner. If they want it, run: ratchet update`
		: "";
};
