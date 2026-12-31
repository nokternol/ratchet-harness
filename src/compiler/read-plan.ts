import { join } from "node:path";
import { CompiledSliceSchema, type ExecutionPlan } from "../core/index.ts";
import { draftProblems } from "./draft-problems.ts";
import { isRunOrder } from "./is-run-order.ts";
import {
	MANIFEST_FILE,
	ManifestSchema,
	PlanIdSchema,
	plansFolder,
	sliceFile,
} from "./plan-files.ts";
import {
	type PlanProblem,
	PlanProblemKind,
	type PlanResult,
} from "./plan-problem.ts";
import { readJson } from "./read-json.ts";
import { wrongGrades } from "./wrong-grades.ts";
export const readPlan = (
	repoRoot: string,
	plan_id: string,
): PlanResult<ExecutionPlan> => {
	const id = PlanIdSchema.safeParse(plan_id);
	if (!id.success)
		return {
			ok: false,
			problems: [
				{
					kind: PlanProblemKind.unreadable,
					where: "plan_id",
					message: id.error.message,
				},
			],
		};
	const folder = join(plansFolder(repoRoot), plan_id);
	const manifest = readJson(join(folder, MANIFEST_FILE), ManifestSchema);
	if (!manifest.ok) return manifest;
	const { execution_order } = manifest.value;
	const read = execution_order.map((s) =>
		readJson(join(folder, sliceFile(s)), CompiledSliceSchema),
	);
	const damaged = read.flatMap((r) => (r.ok ? [] : r.problems));
	if (damaged.length > 0) return { ok: false, problems: damaged };
	const slices = read.flatMap((r) => (r.ok ? [r.value] : []));
	const problems: PlanProblem[] = [
		...draftProblems(slices),
		...wrongGrades(slices),
		...(isRunOrder(execution_order, slices)
			? []
			: [{ kind: PlanProblemKind.wrongOrder, order: execution_order }]),
	];
	return problems.length > 0
		? { ok: false, problems }
		: { ok: true, value: { ...manifest.value, slices } };
};
