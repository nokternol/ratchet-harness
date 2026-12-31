import { expect, it } from "vitest";
import { BrokenToolError, TimedOutError } from "../../src/gates/broken-tool.ts";
import { retryTimeout } from "../../src/gates/retry-timeout.ts";

const slow = new TimedOutError("vitest", "it was stopped after 5 ms");
/** Work that fails with each error in turn, then gives "done". It counts its runs. */
const failingWith = (...errors: Error[]) => {
	const work = { runs: 0, run: async (): Promise<string> => "" };
	work.run = async () => {
		const error = errors[work.runs++];
		if (error) throw error;
		return "done";
	};
	return work;
};

it("gives the second run's result after a time-out", async () => {
	expect(await retryTimeout(failingWith(slow).run)).toBe("done");
});

it("passes on a second time-out", async () => {
	const { run } = failingWith(slow, slow);
	await expect(retryTimeout(run)).rejects.toBe(slow);
});

it.each([
	{ kind: "runs out of time each time", error: slow, runs: 2 },
	{
		kind: "is broken in another way",
		error: new BrokenToolError("tsc", "it gave no report"),
		runs: 1,
	},
])("runs a tool that $kind $runs times at most", async ({ error, runs }) => {
	const work = failingWith(error, error, error);
	await retryTimeout(work.run).catch(() => undefined);
	expect(work.runs).toBe(runs);
});
