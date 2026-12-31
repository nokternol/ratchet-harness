import type { FailureItem } from "../../core/index.ts";
import type { LintReport } from "./reports.ts";

export const readLintReport = (report: LintReport): FailureItem[] => {
	const errors = report.diagnostics.filter(
		(diagnostic) => diagnostic.severity === "error",
	);
	const diagnostics = errors.length > 0 ? errors : report.diagnostics;

	return diagnostics.map((diagnostic) => {
		const advice = diagnostic.advices
			.map((item) => item.text)
			.filter((text) => text !== undefined);
		const hint = advice.join("\n");
		const line = diagnostic.location.start.line;

		return {
			stage: "lint",
			file: diagnostic.location.path,
			...(line > 0 ? { line } : {}),
			code: diagnostic.category,
			message: diagnostic.message,
			...(hint.length > 0 ? { hint } : {}),
		};
	});
};
