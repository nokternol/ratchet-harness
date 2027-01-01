import type { ListedTest, TestRun } from "../core/index.ts";

const escapeRegExp = (value: string): string =>
	value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const ROW_VALUE = /(%[sdifjo#$]|\$[A-Za-z_][\w.]*)/;

/** A name matches itself, and one that holds a place for a row's value matches every row. */
const matcherFor = (name: string): RegExp => {
	const pattern = name
		.split(ROW_VALUE)
		.map((part, index) => (index % 2 === 1 ? ".*" : escapeRegExp(part)))
		.join("");
	return new RegExp(`^${pattern}$`, "i");
};

const PASSED_UNBUILT = "Listed test passed with nothing built";

/** Whether the only fault is that tests pass too soon. When a faithful test does so twice, the list is wrong, not the writer. */
export const onlyPassTooSoon = (faults: readonly string[]): boolean =>
	faults.length > 0 &&
	faults.every((fault) => fault.startsWith(PASSED_UNBUILT));

/** All that can be told when only the whole file is known to pass or fail. */
const fileFaults = (tests: readonly ListedTest[], passed: boolean): string[] =>
	passed && !tests.every(({ passesAlready }) => passesAlready)
		? [`${PASSED_UNBUILT}: ${tests.map(({ name }) => name).join(", ")}`]
		: [];

/** Names what a test run shows to be wrong with nothing built. */
export const runFaults = (
	tests: readonly ListedTest[],
	runs: TestRun[] | { readonly passed: boolean },
): string[] => {
	if (!Array.isArray(runs)) return fileFaults(tests, runs.passed);
	const faults: string[] = [];
	const ran = new Map<ListedTest, TestRun[]>(tests.map((test) => [test, []]));
	for (const run of runs) {
		const test =
			tests.find(({ name }) => name === run.name) ??
			tests.find(({ name }) => matcherFor(name).test(run.name));
		if (test) ran.get(test)?.push(run);
		else faults.push(`Unlisted test ran: ${run.name}`);
	}
	for (const [{ name, passesAlready }, itsRuns] of ran) {
		const states = itsRuns.map(({ state }) => state);
		if (!states.length || states.some((s) => s !== "passed" && s !== "failed"))
			faults.push(`Listed test did not run: ${name}`);
		else if (!passesAlready && states.includes("passed"))
			faults.push(`${PASSED_UNBUILT}: ${name}`);
	}
	return faults;
};
