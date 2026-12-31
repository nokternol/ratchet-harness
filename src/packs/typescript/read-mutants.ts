import type { FailureItem } from "../../core/index.ts";
import type { MutationReport } from "./reports.ts";

export const readMutants = (report: MutationReport): FailureItem[] => {
	const failures: FailureItem[] = [];

	for (const [file, fileData] of Object.entries(report.files)) {
		for (const mutant of fileData.mutants) {
			if (mutant.status === "Survived" || mutant.status === "NoCoverage") {
				const location = mutant.location.start;
				const replacement = mutant.replacement ?? "nothing";
				const message =
					mutant.status === "Survived"
						? `No test fails when this becomes: ${replacement}`
						: "No test runs this line.";

				failures.push({
					stage: "mutation",
					file,
					line: location.line,
					code: mutant.mutatorName,
					message,
				});
			}
		}
	}

	return failures;
};
