import type { TestReport } from "./reports.ts";

const isTimeout = (message: string): boolean =>
	/^(?:Test|Hook) timed out in \d+ms\./.test(message);

export const ranOutOfTime = (report: TestReport): boolean => {
	for (const file of report.files) {
		if (file.errors.some((e) => isTimeout(e.message))) {
			return true;
		}
		for (const test of file.tests) {
			if (test.errors.some((e) => isTimeout(e.message))) {
				return true;
			}
		}
	}
	return false;
};
