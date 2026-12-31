import { type PlanProblem, PlanProblemKind } from "./plan-problem.ts";

export const describeProblem = (problem: PlanProblem): string => {
	switch (problem.kind) {
		case PlanProblemKind.unreadable:
			return `${problem.where} could not be read: ${problem.message}`;
		case PlanProblemKind.duplicateSlice:
			return `two slices are called ${problem.slice}`;
		case PlanProblemKind.unknownDependency:
			return `${problem.slice} needs ${problem.needs}, which is not in the plan`;
		case PlanProblemKind.cycle:
			return `slices need each other in a circle: ${problem.path.join(", ")}`;
		case PlanProblemKind.unsafePath:
			return `${problem.slice} names ${problem.path}, which is not a safe path inside the repo`;
		case PlanProblemKind.writableOracle:
			return `${problem.writer} may write ${problem.glob}, which covers ${problem.oracle}, the test of ${problem.judged}`;
		case PlanProblemKind.vagueFile:
			return `${problem.slice} must name the one file it writes, not ${problem.writes.join(", ")}`;
		case PlanProblemKind.wrongGrade:
			return `${problem.slice} is graded ${problem.stored}, but its signals make it ${problem.expected}`;
		case PlanProblemKind.wrongOrder:
			return `the slices cannot run in this order: ${problem.order.join(", ")}`;
		case PlanProblemKind.planExists:
			return `there is a plan called ${problem.plan_id} already`;
	}
};
