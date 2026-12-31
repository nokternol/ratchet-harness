import { createServer } from "node:net";
import { expect, it } from "vitest";
import { lockPath } from "../../src/gates/lock-path.ts";
import { lockReleased } from "../../src/gates/lock-released.ts";
import { aLockName } from "../support/a-lock.ts";

it("connects once, however long it waits", async () => {
	const name = aLockName();
	let connections = 0;
	const holder = createServer((socket) => {
		connections++;
		setTimeout(() => {
			holder.close();
			socket.destroy();
		}, 200);
	});
	await new Promise<void>((resolve) => holder.listen(lockPath(name), resolve));
	await lockReleased(name);
	expect(connections).toBe(1);
});
