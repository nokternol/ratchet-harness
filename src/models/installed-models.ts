import { hasCommand } from "../core/index.ts";
import type { CommandEntry } from "./model-types.ts";

const KNOWN_COMMANDS: readonly CommandEntry[] = [
	{ via: "claude", name: "claude", starts: "T3_ARCHITECTURAL" },
	{ via: "codex", name: "codex", starts: "T3_ARCHITECTURAL" },
	{ via: "agy", name: "agy", starts: "T3_ARCHITECTURAL" },
];

export const installedModels = (path: string): CommandEntry[] => {
	const has = hasCommand(path);
	return KNOWN_COMMANDS.filter(({ name }) => has(name));
};
