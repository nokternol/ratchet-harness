import { z } from "zod";

// The shapes that every part shares. docs/adr says why each differs from the first design.

/** What a project or a user tells a model that builds. It changes what a model is told, never what judges it. */
export const AdviceSchema = z.strictObject({
	/** Sent when this check fails. */
	check: z.string().min(1).optional(),
	/** Sent when a failure's code or message holds this. With neither, it is always sent. */
	contains: z.string().min(1).optional(),
	say: z.string().trim().min(1),
});
export type Advice = z.infer<typeof AdviceSchema>;

export interface ModelReply {
	readonly text: string;
	/** The model hit the limit on its length, so this is not all it had to say. */
	readonly isCut?: boolean;
}

export interface LlmClient {
	/** What its user has learned to tell this model, and no other. */
	readonly advice?: readonly Advice[];
	complete(params: {
		system: string;
		user: string;
		jsonMode?: boolean;
	}): Promise<ModelReply>;
}

export const GateStageSchema = z.enum([
	"build",
	"lint",
	"test",
	"mutation",
	"security",
]);
export type GateStage = z.infer<typeof GateStageSchema>;

export const FailureItemSchema = z.object({
	/** The name of the check that failed, which may be a project's own. */
	stage: z.string().min(1),
	file: z.string(),
	line: z.number().int().nonnegative().optional(),
	code: z.string(),
	message: z.string(),
	hint: z.string().optional(),
});
export type FailureItem = z.infer<typeof FailureItemSchema>;

export interface FailurePacket {
	stage: string;
	fingerprint: string; // 16-char SHA-256 of sorted structural identities
	total_count: number;
	truncated_count: number;
	items: FailureItem[];
}

export interface GateAdapter {
	stage: string;
	/** It can only check the whole project, never just some files. */
	isWhole?: boolean;
	/** The command that mends what its tool can mend by itself. */
	mend?: string;
	run(
		repoRoot: string,
		oraclePaths: string[],
	): Promise<{ passed: true } | { passed: false; packet: FailurePacket }>;
}

export interface ContextCurator {
	curate(
		repoRoot: string,
		entryFiles: string[],
		maxTotalChars?: number,
		also?: {
			/** Files that git ignores are never shown. */
			readonly isIgnored?: (path: string) => boolean;
			/** Names whose home the reader has not been told. The files that export them are shown too. */
			readonly named?: readonly string[];
		},
	): Promise<{ paths: string[]; formatted: string }>;
}

/** One test as the agreed plan lists it. */
export interface ListedTest {
	readonly name: string;
	/** All the text under the name. */
	readonly entry: string;
	/** The code after "Then". */
	readonly assertion: string;
	readonly passesAlready: boolean;
}

export interface ListedFile {
	readonly judges: readonly string[];
	readonly tests: readonly ListedTest[];
}

/** How a language's test files are read, to see that one says what the plan lists. */
export interface TestTextRules {
	/** Names what a written test file lacks, or adds. */
	faults(listed: ListedFile, content: string): string[];
	isOneAssertion(code: string): boolean;
	/** A contract as a file that tests can load before anything is built. Without this, the contract is put in place as it is. */
	standIn?(path: string, contract: string): string;
}

/** What became of one test. */
export interface TestRun {
	readonly name: string;
	readonly state: "passed" | "failed" | "skipped" | "pending";
}

export interface LanguagePack {
	id: string;
	gates: Partial<Record<GateStage, GateAdapter>>;
	/** Checks that this project does without. A slice that asks for one is built, and the report says that it was left out. */
	notUsed?: readonly GateStage[];
	curator: ContextCurator;
	oneWayDoorGlobs: string[];
	/** The tools that these checks need and the project does not have. */
	missingTools?: (repoRoot: string, stages: readonly GateStage[]) => string[];
	/** Runs one test file. Says what became of each test or, when its tool cannot tell, of the file. A pack without it cannot write tests. */
	runTests?: (
		repoRoot: string,
		file: string,
	) => Promise<TestRun[] | { readonly passed: boolean }>;
	/** Without it, a test file is only searched for each listed name and assertion. */
	testText?: TestTextRules;
	/** The project's own checks. Every slice must pass them, in this order, once its tests pass. */
	checks?: readonly GateAdapter[];
	/** Files that no model may write, whatever a plan says. */
	protects?: readonly string[];
	/** Sent to every model that builds. */
	advice?: readonly Advice[];
	limits?: Limits;
}

export const ComplexityGradeSchema = z.enum([
	"T1_MECHANICAL",
	"T2_INTEGRATION",
	"T3_ARCHITECTURAL",
]);
export type ComplexityGrade = z.infer<typeof ComplexityGradeSchema>;

const perGrade = (value: z.ZodNumber) =>
	z.strictObject({ T1: value, T2: value, T3: value }).partial().optional();
/** What a project sets for itself, for each grade of work. */
export const LimitsSchema = z.strictObject({
	/** How often one model may try before the next takes over. */
	tries: perGrade(z.number().int().min(1).max(10)),
	/** The share of planted faults that the tests must catch, out of 100. */
	mutationScore: perGrade(z.number().min(0).max(100)),
});
export type Limits = z.infer<typeof LimitsSchema>;

export const SignalsSchema = z.object({
	estimated_file_count: z.number().int().min(1),
	/** The harm a mistake could do if every check passed and undoing the slice did not repair it; null for none. */
	harm_past_checks: z.string().trim().min(10).nullable(),
	touches_external_io: z.boolean(),
});

export const CompiledSliceSchema = z.object({
	id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
	depends_on: z.array(z.string()),
	signals: SignalsSchema,
	complexity: ComplexityGradeSchema,
	alm: z.object({
		title: z.string().min(5),
		plain_english_deliverable: z.string().min(20),
		acceptance_criteria: z.array(z.string().min(10)).min(1),
		external_id: z.string().optional(),
	}),
	harness: z.object({
		allowed_write_globs: z.array(z.string().min(1)).min(1),
		readonly_oracle_paths: z.array(z.string().min(1)).min(1),
		gates: z.array(GateStageSchema).min(1),
		max_ratchet_iterations: z.number().int().min(1).max(10),
		mutation_threshold: z.number().min(0).max(100).optional(),
	}),
});
export type CompiledSlice = z.infer<typeof CompiledSliceSchema>;

export interface ExecutionPlan {
	plan_id: string;
	receipt_sha256: string;
	execution_order: string[]; // Topologically sorted slice IDs
	slices: CompiledSlice[];
}

export const TriageVerdictSchema = z.discriminatedUnion("cause", [
	z.object({
		cause: z.literal("MISSING_CONTEXT"),
		missing_paths: z.array(z.string().min(1)).min(1),
		reason: z.string().min(1),
	}),
	z.object({
		cause: z.literal("SCOPE_TOO_NARROW"),
		additional_write_globs: z.array(z.string().min(1)).min(1),
		crosses_one_way_door: z.boolean(),
		reason: z.string().min(1),
	}),
	z.object({
		cause: z.literal("ORACLE_DEFECT"),
		oracle_path: z.string().min(1),
		contradiction: z.string().min(1),
	}),
	z.object({
		cause: z.literal("MODEL_CEILING"),
		reason: z.string().min(1),
	}),
]);

export const HarnessCommandSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("SET_TREE"),
		rootName: z.string(),
		files: z.array(z.string()),
	}),
	z.object({
		type: z.literal("OPEN_FILE"),
		path: z.string(),
		content: z.string(),
		highlight: z
			.object({ fromLine: z.number().int(), toLine: z.number().int() })
			.optional(),
	}),
	z.object({
		type: z.literal("SHOW_DIFF"),
		path: z.string(),
		before: z.string(),
		after: z.string(),
	}),
	z.object({ type: z.literal("CLOSE_TAB"), path: z.string() }),
	z.object({
		type: z.literal("SET_DECISION"),
		index: z.number().int(),
		total: z.number().int(),
		title: z.string(),
		badge: z.string(),
		whatChanges: z.string(),
		liveRisk: z.string(),
		otherOption: z.string(),
	}),
	z.object({ type: z.literal("SHUTDOWN") }),
]);

export const UiEventSchema = z.discriminatedUnion("type", [
	z.object({
		type: z.literal("DECIDE"),
		action: z.enum(["approve", "flip", "ask"]),
		question: z.string().optional(),
	}),
	z.object({ type: z.literal("REQUEST_FILE"), path: z.string() }),
	z.object({
		type: z.literal("OPEN_IN_EDITOR"),
		path: z.string(),
		line: z.number().int().optional(),
	}),
]);
