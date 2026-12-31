import { z } from "zod";

/** Biome's `--reporter=json`. */
export const LintReportSchema = z.object({
	diagnostics: z.array(
		z.object({
			severity: z.string(),
			category: z.string(),
			message: z.string(),
			location: z.object({
				path: z.string(),
				start: z.object({ line: z.number().int().nonnegative() }),
			}),
			/** Biome's advice, such as "Safe fix: Use const instead." */
			advices: z.array(z.object({ text: z.string().optional() })),
		}),
	),
});
export type LintReport = z.infer<typeof LintReportSchema>;

const TestErrorSchema = z.object({
	name: z.string(),
	message: z.string(),
	/** Expected and received values, line by line. */
	diff: z.string().optional(),
	/** The line in the test file, when the error came through it. */
	line: z.number().int().positive().optional(),
});

/** What vitest-reporter.ts writes. Paths are from the project's root. */
export const TestReportSchema = z.object({
	/** Errors that escaped every test, such as a promise nobody waited for, each with the file it came from. */
	unhandled: z.array(TestErrorSchema.extend({ path: z.string() })).optional(),
	files: z.array(
		z.object({
			path: z.string(),
			/** Errors outside any test, such as a file that could not load. */
			errors: z.array(TestErrorSchema),
			tests: z.array(
				z.object({
					name: z.string(),
					state: z.enum(["passed", "failed", "skipped", "pending"]),
					errors: z.array(TestErrorSchema),
				}),
			),
		}),
	),
});
export type TestReport = z.infer<typeof TestReportSchema>;

/** Stryker's JSON report. */
export const MutationReportSchema = z.object({
	files: z.record(
		z.string(),
		z.object({
			mutants: z.array(
				z.object({
					mutatorName: z.string(),
					replacement: z.string().optional(),
					status: z.string(),
					location: z.object({
						start: z.object({ line: z.number().int().positive() }),
					}),
				}),
			),
		}),
	),
});
export type MutationReport = z.infer<typeof MutationReportSchema>;
