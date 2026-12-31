import type { GuidanceStep } from "./project-settings.ts";
import { readSettings } from "./project-settings.ts";

/** What this project adds to the harness's own words for one step. It comes after them and never in place of them, so an update changes neither. */
export const ownGuidance = (repoRoot: string, step: GuidanceStep): string => {
	const added = readSettings(repoRoot)?.guidance[step] ?? [];
	return added.length > 0
		? `\n\nThis project adds:\n${added.map((one) => `- ${one}`).join("\n")}`
		: "";
};
