import { existsSync } from "node:fs";
import { join } from "node:path";
import { cutPlan, describeProblem, writePlan } from "../compiler/index.ts";
import type { CompiledSlice, ExecutionPlan } from "../core/index.ts";
import { repoFiles, toolRunner } from "../gates/index.ts";
import { userModels } from "../models/index.ts";
import {
	type Draft,
	endDraft,
	namesFile,
	RECORD_GUIDANCE,
	readDraft,
	readPlanFile,
} from "../planning/index.ts";
import { listProblems, testListIn } from "../test-writer/index.ts";
import type { Ending, Place } from "./command-types.ts";

const formatSaved = (plan: ExecutionPlan, { talk }: Draft): string => {
	const grades = new Map(plan.slices.map((s) => [s.id, s.complexity]));
	return [
		`The owner approved ${plan.plan_id}. It is cut into ${plan.slices.length} parts:`,
		...plan.execution_order.map((id) => `- ${id} (${grades.get(id)})`),
		"",
		RECORD_GUIDANCE,
		...(talk.length > 0
			? [
					"What was said:",
					...talk.map(
						({ title, from, text }) => `- ${title}, ${from}: ${text}`,
					),
				]
			: []),
		"",
		"Cheap models build it now. Do not write the code yourself.",
		`Run, in the background: ratchet run ${plan.plan_id}`,
	].join("\n");
};

/** Files that a slice may write and the plan never names: work its owner never agreed to. */
const unplanned = (plan: string, slices: readonly CompiledSlice[]): string[] =>
	slices.flatMap(({ id, harness }) =>
		harness.allowed_write_globs
			.filter((path) => !namesFile(plan, path))
			.map(
				(path) => `Slice ${id} may write ${path}, which the plan never names`,
			),
	);

/** Cuts the words that the owner approved, and no others, into slices that can be built. */
export const cutApproved = async (
	name: string,
	words: string,
	place: Place,
	say: (line: string) => void,
): Promise<Ending> => {
	const { repoRoot, modelList, env, timeoutMs } = place;
	const reading = readPlanFile(words);
	const tests = testListIn(reading.ok ? reading.plan : "");
	if (!reading.ok || !tests.ok)
		throw new Error("The approved plan can no longer be read");
	const maker = userModels({ listPath: modelList, env, timeoutMs }).at(-1);
	if (!maker) throw new Error("no model is listed");
	say(`Approved. ${maker.name} cuts the plan into parts`);
	const isThere = (path: string) => existsSync(join(repoRoot, path));
	const cut = await cutPlan({
		model: maker.client,
		plan: reading.plan,
		receipt: reading.decisions ?? "None",
		repoFiles: await repoFiles(toolRunner(timeoutMs), repoRoot),
		maxRetries: 2,
		problemsWith: (slices) => [
			...unplanned(reading.plan, slices),
			...(tests.value.files.size > 0
				? listProblems(tests.value, slices, isThere)
				: []),
		],
	});
	if (!cut.ok)
		return {
			exitCode: 1,
			text: `The plan was approved, but it could not be cut: ${cut.problem}\nTo try again: ratchet next ${name}\nIf the plan is at fault, mend it first. The owner then approves it again.`,
		};
	const plan: ExecutionPlan = { ...cut.value, plan_id: name };
	const problems = writePlan(repoRoot, plan, { words, replaces: true });
	if (problems.length > 0)
		return { exitCode: 1, text: problems.map(describeProblem).join("\n") };
	const draft = readDraft(repoRoot, name);
	endDraft(repoRoot, name);
	return { exitCode: 0, text: formatSaved(plan, draft) };
};
