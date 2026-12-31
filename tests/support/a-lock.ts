import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { onTestFinished } from "vitest";

/** A lock no other test uses. */
export const aLockName = (): string => `test-${randomUUID()}`;

const source = (path: string): string =>
	JSON.stringify(new URL(`../../src/gates/${path}`, import.meta.url).href);

/** Another process running this script, once it has printed something. */
const aProcess = async (script: string): Promise<ChildProcess> => {
	const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
		stdio: ["ignore", "pipe", "inherit"],
	});
	onTestFinished(() => void child.kill("SIGKILL"));
	await once(child.stdout, "data");
	return child;
};

/** Another process that has the lock, and keeps it until it is killed. */
export const aProcessHolding = (name: string): Promise<ChildProcess> =>
	aProcess(`
import { tryLock } from ${source("try-lock.ts")};
await tryLock(${JSON.stringify(name)});
process.stdout.write("held");
setInterval(() => {}, 1000);
`);

/** Another process that is connected to the lock's holder, waiting for it to let go. */
export const aProcessWaitingFor = (name: string): Promise<ChildProcess> =>
	aProcess(`
import { connect } from "node:net";
import { lockPath } from ${source("lock-path.ts")};
connect(lockPath(${JSON.stringify(name)}), () => process.stdout.write("waiting"));
`);
