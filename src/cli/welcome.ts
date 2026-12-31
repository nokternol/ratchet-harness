import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PLANS_FOLDER } from "../core/index.ts";
import { projectVersion } from "./skill-file.ts";
import { mismatch, VERSION } from "./version.ts";

const DRAFT = /^\.draft-(.+)\.json$/;

/** What an agent, or a person, sees first: what this is, and the one thing to do next. */
export const welcome = (repoRoot: string): string => {
	const folder = join(repoRoot, PLANS_FOLDER);
	const drafts = existsSync(folder)
		? readdirSync(folder).flatMap((file) => DRAFT.exec(file)?.[1] ?? [])
		: [];
	const project = projectVersion(repoRoot);
	return [
		`ratchet ${VERSION}`,
		...(project ? mismatch(project) : []),
		"ratchet plans a change with its owner, then has cheap models build it. It tells you each step.",
		"",
		"First time: ratchet init",
		'New work:   ratchet start <short-name> "<the owner\'s own words>"',
		"Carry on:   ratchet next <short-name>",
		'They answered in the chat: ratchet heard <short-name> "<their exact words>"',
		...(drafts.length > 0 ? [`In progress: ${drafts.join(", ")}`] : []),
		"",
		"Do what each command prints, then run the command it names. Only the owner approves, in the window that opens.",
		"",
		"Also: ratchet run <name> [--fresh] | tickets <name> | pickup <file> | check [--fresh] | models | update | window <command>",
	].join("\n");
};
