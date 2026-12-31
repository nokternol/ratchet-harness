import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PlanIdSchema } from "../compiler/index.ts";
import { toolRunner } from "../gates/index.ts";
import {
	namesFile,
	PICKUP_GUIDANCE,
	readDraft,
	readPlanFile,
	readTicket,
	saveDraft,
	type Ticket,
} from "../planning/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { ownGuidance } from "./own-guidance.ts";
import { isCut, planFile } from "./plan-place.ts";

/** What has moved since the ticket was made, for the agent to look at first. */
const sinceThen = async (
	{ made_at, words }: Ticket,
	{ repoRoot, timeoutMs }: Place,
): Promise<string> => {
	const unknown =
		"This copy of the project does not have the commit that the ticket was made from, so every file it names may have changed.";
	if (!made_at) return unknown;
	const { exitCode, stdout } = await toolRunner(timeoutMs)({
		tool: "git",
		args: [
			...["diff", "--name-only", "--no-renames", "-z"],
			...["--end-of-options", made_at, "--"],
		],
		cwd: repoRoot,
	});
	if (exitCode !== 0) return unknown;
	const changed = stdout
		.split("\0")
		.filter((path) => path && namesFile(words, path));
	return changed.length > 0
		? `Changed since the ticket was made: ${changed.join(", ")}`
		: "No file that it names has changed since the ticket was made.";
};

const missing = ({ needs }: Ticket, repoRoot: string): string[] =>
	needs.flatMap(({ part, title, files }) => {
		const gone = files.filter((path) => !existsSync(join(repoRoot, path)));
		return gone.length > 0
			? [
					`It needs "${title}" (${part}) first, and ${gone.join(", ")} is not here. Tell the owner before you go on.`,
				]
			: [];
	});

/** Starts from a ticket, in any session and any copy of the project. The part is reviewed and approved again, because the code or the ticket may have changed. */
export const pickUp = async (file: string, place: Place): Promise<Ending> => {
	const { repoRoot } = place;
	const refused = (text: string): Ending => ({ exitCode: 2, text });
	const path = resolve(repoRoot, file);
	if (!existsSync(path)) return refused(`There is no file ${file}`);
	const read = readTicket(readFileSync(path, "utf8"));
	if (!read.ok) return refused(`${file}: ${read.problem}`);
	const { ticket } = read;
	const { words, slice } = ticket;
	const reading = readPlanFile(words);
	if (!reading.ok) return refused(`${file}: ${reading.problem}`);
	const name = PlanIdSchema.parse(`${ticket.plan}-${ticket.part}`);
	if (isCut(repoRoot, name))
		return refused(
			`${name} was picked up and approved here already. Run: ratchet next ${name}`,
		);
	const plan = join(repoRoot, planFile(name));
	if (existsSync(plan))
		return refused(
			`${planFile(name)} is there already. Carry on with: ratchet next ${name}`,
		);
	mkdirSync(join(repoRoot, "plans"), { recursive: true });
	writeFileSync(plan, words);
	saveDraft(repoRoot, name, {
		...readDraft(repoRoot, name),
		brought: { words, slice },
	});
	return {
		exitCode: 0,
		text: [
			`Made ${planFile(name)} from the ticket.`,
			[...missing(ticket, repoRoot), await sinceThen(ticket, place)].join("\n"),
			`${PICKUP_GUIDANCE}${ownGuidance(repoRoot, "plan")}`,
			`Then run: ratchet next ${name}\nAnother model reviews it, and the owner approves it, as with any plan.`,
		].join("\n\n"),
	};
};
