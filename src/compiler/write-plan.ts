import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { ExecutionPlan } from "../core/index.ts";
import {
	MANIFEST_FILE,
	PlanIdSchema,
	plansFolder,
	SLICES_FOLDER,
	sliceFile,
	WORDS_FILE,
} from "./plan-files.ts";
import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";

/** Saves the slices, and the words they were cut from when given, so that a later edit to the owner's file changes nothing. A saved plan is kept, unless this one replaces it. */
export const writePlan = (
	repoRoot: string,
	plan: ExecutionPlan,
	{
		words,
		replaces = false,
	}: { readonly words?: string; readonly replaces?: boolean } = {},
): PlanProblem[] => {
	const id = PlanIdSchema.safeParse(plan.plan_id);
	if (!id.success)
		return [
			{
				kind: PlanProblemKind.unreadable,
				where: "plan_id",
				message: id.error.message,
			},
		];
	const folder = join(plansFolder(repoRoot), plan.plan_id);
	if (existsSync(folder) && !replaces)
		return [{ kind: PlanProblemKind.planExists, plan_id: plan.plan_id }];
	mkdirSync(plansFolder(repoRoot), { recursive: true });
	const fresh = mkdtempSync(join(plansFolder(repoRoot), ".new-"));
	try {
		const { slices, ...manifest } = plan;
		writeFileSync(
			join(fresh, MANIFEST_FILE),
			JSON.stringify(manifest, null, 2),
		);
		if (words !== undefined) writeFileSync(join(fresh, WORDS_FILE), words);
		mkdirSync(join(fresh, SLICES_FOLDER));
		for (const s of slices)
			writeFileSync(join(fresh, sliceFile(s.id)), JSON.stringify(s, null, 2));
		const old = `${fresh}.old`;
		if (existsSync(folder)) renameSync(folder, old);
		renameSync(fresh, folder);
		rmSync(old, { recursive: true, force: true });
	} catch (error) {
		rmSync(fresh, { recursive: true, force: true });
		throw error;
	}
	return [];
};
