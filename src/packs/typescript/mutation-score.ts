import type { MutationReport } from "./reports.ts";

export const mutationScore = (report: MutationReport): number => {
	const caught = Object.values(report.files).reduce((acc, file) => {
		return (
			acc +
			file.mutants.filter(
				(m) => m.status === "Killed" || m.status === "Timeout",
			).length
		);
	}, 0);

	const missed = Object.values(report.files).reduce((acc, file) => {
		return (
			acc +
			file.mutants.filter(
				(m) => m.status === "Survived" || m.status === "NoCoverage",
			).length
		);
	}, 0);

	const total = caught + missed;
	if (total === 0) return 100;
	return (100 * caught) / total;
};
