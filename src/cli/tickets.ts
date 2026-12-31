import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	compileSlices,
	describeProblem,
	readPlan,
	readWords,
} from "../compiler/index.ts";
import { PLANS_FOLDER } from "../core/index.ts";
import { toolRunner } from "../gates/index.ts";
import {
	type ApprovedPlan,
	namesFile,
	readPlanFile,
	TICKETS_GUIDANCE,
	type Ticket,
	ticketFor,
	ticketPage,
} from "../planning/index.ts";
import { listProblems, testListIn } from "../test-writer/index.ts";
import type { Ending, Place } from "./command-types.ts";
import { ownGuidance } from "./own-guidance.ts";
import { isCut, planName } from "./plan-place.ts";

/** What would stop this ticket from being built by someone who has nothing else. */
const faultsIn = ({ words, slice }: Ticket): string[] => {
	const reading = readPlanFile(words);
	if (!reading.ok) return [reading.problem];
	const tests = testListIn(reading.plan);
	if (!tests.ok) return [...tests.problems];
	const cut = compileSlices([slice]);
	if (!cut.ok) return cut.problems.map(describeProblem);
	const isOld = (path: string) =>
		!tests.value.files.has(path) &&
		slice.harness.readonly_oracle_paths.includes(path);
	return [
		...slice.harness.allowed_write_globs
			.filter((path) => !namesFile(reading.plan, path))
			.map((path) => `it does not name ${path}`),
		...listProblems(tests.value, cut.value.slices, isOld),
	];
};

const commitNow = async ({
	repoRoot,
	timeoutMs,
}: Place): Promise<string | undefined> => {
	const { exitCode, stdout } = await toolRunner(timeoutMs)({
		tool: "git",
		args: ["rev-parse", "--verify", "--quiet", "HEAD"],
		cwd: repoRoot,
	});
	return exitCode === 0 ? stdout.trim() : undefined;
};

/** Writes a ticket for each part of an approved plan, for people to read and for any session to build from. Asks no model, and posts nothing. */
export const tickets = async (
	target: string,
	place: Place,
): Promise<Ending> => {
	const { repoRoot } = place;
	const name = planName(target);
	const refused = (text: string): Ending => ({ exitCode: 2, text });
	if (!isCut(repoRoot, name))
		return refused(
			`${name} is not approved yet, so there is nothing to make tickets from. Run: ratchet next ${name}`,
		);
	const saved = readPlan(repoRoot, name);
	if (!saved.ok) return refused(saved.problems.map(describeProblem).join("\n"));
	const reading = readPlanFile(readWords(repoRoot, name));
	const tests = testListIn(reading.ok ? reading.plan : "");
	if (!reading.ok || !tests.ok)
		return refused(`The approved words of ${name} can no longer be read`);
	const { execution_order: order, slices } = saved.value;
	const commit = await commitNow(place);
	const approved: ApprovedPlan = {
		name,
		ask: reading.ask,
		plan: reading.plan,
		decisions: reading.decisions ?? "None",
		tests: tests.value,
		slices: order.flatMap((id) => slices.filter((one) => one.id === id)),
		...(commit && { commit }),
	};
	const made = approved.slices.map((slice, at) => {
		const ticket = ticketFor(slice, approved);
		const file = `${String(at + 1).padStart(2, "0")}-${slice.id}`;
		const page = ticketPage(ticket, slice, approved, `${file}.ratchet.json`);
		return { ticket, file, page, title: slice.alm.title };
	});
	const faults = made.flatMap(({ ticket }) =>
		faultsIn(ticket).map((fault) => `${ticket.part}: ${fault}`),
	);
	if (faults.length > 0)
		return refused(
			`These parts cannot stand by themselves, so no ticket was written:\n${faults.join("\n")}`,
		);
	const folder = join(PLANS_FOLDER, name, "tickets");
	rmSync(join(repoRoot, folder), { recursive: true, force: true });
	mkdirSync(join(repoRoot, folder), { recursive: true });
	for (const { ticket, file, page } of made) {
		writeFileSync(join(repoRoot, folder, `${file}.md`), page);
		writeFileSync(
			join(repoRoot, folder, `${file}.ratchet.json`),
			`${JSON.stringify(ticket, null, 2)}\n`,
		);
	}
	return {
		exitCode: 0,
		text: [
			`Wrote ${made.length} ${made.length === 1 ? "ticket" : "tickets"} in ${folder}, in the order to build them:`,
			...made.map(({ ticket, file, title }) => {
				const first = ticket.needs.map(({ part }) => part).join(", ");
				return `- ${file}.md and ${file}.ratchet.json: ${title}${first && ` (needs ${first})`}`;
			}),
			"",
			`${TICKETS_GUIDANCE}${ownGuidance(repoRoot, "tickets")}`,
		].join("\n"),
	};
};
