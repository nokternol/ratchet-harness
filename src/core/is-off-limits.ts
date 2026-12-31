import { PLANS_FOLDER } from "./plans-folder.ts";

const NEVER_FOLDERS = [".git", "node_modules", PLANS_FOLDER];

/** A path in a folder that no plan and no model may touch. */
export const isOffLimits = (path: string): boolean =>
	path.split("/").some((part) => NEVER_FOLDERS.includes(part));
