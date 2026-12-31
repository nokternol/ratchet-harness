import { expect, it } from "vitest";
import { withLock } from "../../src/gates/with-lock.ts";
import { aLockName, aProcessHolding } from "../support/a-lock.ts";

it("does one piece of work at a time", async () => {
	const name = aLockName();
	const events: string[] = [];
	const work = (id: string) => async () => {
		events.push(`${id} starts`);
		await new Promise((resolve) => setTimeout(resolve, 20));
		events.push(`${id} ends`);
	};
	await Promise.all([withLock(name, work("a")), withLock(name, work("b"))]);
	const order = events[0] === "a starts" ? ["a", "b"] : ["b", "a"];
	expect(events).toEqual(order.flatMap((id) => [`${id} starts`, `${id} ends`]));
});

it("gives back what the work gave", async () => {
	expect(await withLock(aLockName(), async () => 7)).toBe(7);
});

it("passes on the error when the work fails", async () => {
	const failing = () => Promise.reject(new Error("broke"));
	await expect(withLock(aLockName(), failing)).rejects.toThrow("broke");
});

it("lets go when the work fails", async () => {
	const name = aLockName();
	const failing = () => Promise.reject(new Error("broke"));
	await withLock(name, failing).catch(() => undefined);
	expect(await withLock(name, async () => "free")).toBe("free");
});

it("takes over from a process that was killed", async () => {
	const name = aLockName();
	const holder = await aProcessHolding(name);
	const waiting = withLock(name, async () => "free");
	holder.kill("SIGKILL");
	expect(await waiting).toBe("free");
});
