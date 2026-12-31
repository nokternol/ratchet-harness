import { retryTimeout } from "./retry-timeout.ts";
import { runGates } from "./run-gates.ts";
import { withLock } from "./with-lock.ts";

/** Runs the gates as the only run on the machine. One that is out of time is run once more. */
export const runChecks = ({
	lockName,
	...wanted
}: Parameters<typeof runGates>[0] & {
	readonly lockName: string;
}): ReturnType<typeof runGates> =>
	withLock(lockName, () => retryTimeout(() => runGates(wanted)));
