import { once } from "node:events";
import { expect, it } from "vitest";
import { tryLock } from "../../src/gates/try-lock.ts";
import { aLockName, aProcessWaitingFor } from "../support/a-lock.ts";

it("gives the lock to the first who asks", async () => {
	const release = await tryLock(aLockName());
	expect(release).toBeTypeOf("function");
	release?.();
});

it("refuses a second while the first has the lock", async () => {
	const name = aLockName();
	const release = await tryLock(name);
	expect(await tryLock(name)).toBeUndefined();
	release?.();
});

it("keeps the lock when a process that waits for it is killed", async () => {
	const name = aLockName();
	const release = await tryLock(name);
	const waiter = await aProcessWaitingFor(name);
	waiter.kill("SIGKILL");
	await once(waiter, "close");
	expect(await tryLock(name)).toBeUndefined();
	release?.();
});

it("gives the lock again once it is released", async () => {
	const name = aLockName();
	(await tryLock(name))?.();
	const release = await tryLock(name);
	expect(release).toBeTypeOf("function");
	release?.();
});

it("keeps locks with different names apart", async () => {
	const first = await tryLock(aLockName());
	const second = await tryLock(aLockName());
	expect(second).toBeTypeOf("function");
	first?.();
	second?.();
});

it("does not call a lock it cannot make held", async () => {
	await expect(tryLock("x".repeat(200))).rejects.toThrow();
});
