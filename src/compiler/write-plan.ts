import { join } from "node:path";
import type { ExecutionPlan } from "../core/index.ts";
import { freshFolder, isThere, move, putText, remove } from "../disk/index.ts";
import {
	MANIFEST_FILE,
	PlanIdSchema,
	plansFolder,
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
	if (isThere(folder) && !replaces)
		return [{ kind: PlanProblemKind.planExists, plan_id: plan.plan_id }];
	const fresh = freshFolder(".new-", plansFolder(repoRoot));
	try {
		const { slices, ...manifest } = plan;
		putText(join(fresh, MANIFEST_FILE), JSON.stringify(manifest, null, 2));
		if (words !== undefined) putText(join(fresh, WORDS_FILE), words);
		for (const s of slices)
			putText(join(fresh, sliceFile(s.id)), JSON.stringify(s, null, 2));
		const old = `${fresh}.old`;
		if (isThere(folder)) move(folder, old);
		move(fresh, folder);
		remove(old);
	} catch (error) {
		remove(fresh);
		throw error;
	}
	return [];
};
