import type { ComplexityGrade } from "../core/index.ts";

/** Every way a plan can be wrong. */
export const PlanProblemKind = {
	/** A file or draft that does not fit its schema, or is not there. */
	unreadable: "UNREADABLE",
	duplicateSlice: "DUPLICATE_SLICE",
	unknownDependency: "UNKNOWN_DEPENDENCY",
	cycle: "CYCLE",
	unsafePath: "UNSAFE_PATH",
	writableOracle: "WRITABLE_ORACLE",
	/** Work for a model with no tools must name the one file it writes: it cannot look for it. */
	vagueFile: "VAGUE_FILE",
	wrongGrade: "WRONG_GRADE",
	wrongOrder: "WRONG_ORDER",
	planExists: "PLAN_EXISTS",
} as const;

export type PlanProblem =
	| {
			readonly kind: typeof PlanProblemKind.unreadable;
			readonly where: string;
			readonly message: string;
	  }
	| {
			readonly kind: typeof PlanProblemKind.duplicateSlice;
			readonly slice: string;
	  }
	| {
			readonly kind: typeof PlanProblemKind.unknownDependency;
			readonly slice: string;
			readonly needs: string;
	  }
	| {
			readonly kind: typeof PlanProblemKind.cycle;
			/** Each slice needs the next. The first is repeated at the end. */
			readonly path: readonly string[];
	  }
	| {
			readonly kind: typeof PlanProblemKind.unsafePath;
			readonly slice: string;
			readonly path: string;
	  }
	| {
			readonly kind: typeof PlanProblemKind.writableOracle;
			/** The slice that could write the oracle. */
			readonly writer: string;
			readonly glob: string;
			/** The slice the oracle judges. */
			readonly judged: string;
			readonly oracle: string;
	  }
	| {
			readonly kind: typeof PlanProblemKind.vagueFile;
			readonly slice: string;
			readonly writes: readonly string[];
	  }
	| {
			readonly kind: typeof PlanProblemKind.wrongGrade;
			readonly slice: string;
			readonly stored: ComplexityGrade;
			readonly expected: ComplexityGrade;
	  }
	| {
			readonly kind: typeof PlanProblemKind.wrongOrder;
			readonly order: readonly string[];
	  }
	| {
			readonly kind: typeof PlanProblemKind.planExists;
			readonly plan_id: string;
	  };

/** What reading or compiling gives: the whole value, or every problem found. */
export type PlanResult<T> =
	| { readonly ok: true; readonly value: T }
	| { readonly ok: false; readonly problems: readonly PlanProblem[] };
