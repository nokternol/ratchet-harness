import { expect, it } from "vitest";
import { lockReleased } from "../../src/gates/lock-released.ts";
import { tryLock } from "../../src/gates/try-lock.ts";
import { aLockName } from "../support/a-lock.ts";

it("ends at once when nobody holds the lock", async () => {
	expect(await lockReleased(aLockName())).toBeUndefined();
});

it("ends only after the holder lets go", async () => {
	const name = aLockName();
	const release = await tryLock(name);
	const events: string[] = [];
	const waiting = lockReleased(name).then(() => events.push("waiter goes on"));
	await new Promise((resolve) => setTimeout(resolve, 50));
	events.push("holder lets go");
	release?.();
	await waiting;
	expect(events).toEqual(["holder lets go", "waiter goes on"]);
});
