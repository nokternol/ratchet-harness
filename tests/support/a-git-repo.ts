import { execFileSync } from "node:child_process";
import { aRepo, putFile } from "./a-repo.ts";

/** A repo that git knows, holding these files. */
export const aGitRepo = (files: Readonly<Record<string, string>>): string => {
	const root = aRepo();
	execFileSync("git", ["init", "-q"], { cwd: root });
	for (const [path, text] of Object.entries(files)) putFile(root, path, text);
	return root;
};

/** Has git track every file as it is now. */
export const stageAll = (root: string): void => {
	execFileSync("git", ["add", "--all"], { cwd: root });
};
