import { once } from "node:events";
import { connect } from "node:net";
import { expect, it } from "vitest";
import { lockPath } from "../../src/gates/lock-path.ts";
import { tryLock } from "../../src/gates/try-lock.ts";
import { aLockName } from "../support/a-lock.ts";

it("closes a waiting connection once the lock is released", async () => {
	const name = aLockName();
	const release = await tryLock(name);
	const waiting = connect(lockPath(name)).resume();
	await once(waiting, "connect");
	const closed = once(waiting, "close").then(() => "closed");
	release?.();
	expect(await closed).toBe("closed");
});
