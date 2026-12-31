import { lockReleased } from "./lock-released.ts";
import { tryLock } from "./try-lock.ts";

export const withLock = async <T>(
	name: string,
	work: () => Promise<T>,
): Promise<T> => {
	let release = await tryLock(name);
	while (!release) {
		await lockReleased(name);
		release = await tryLock(name);
	}
	try {
		return await work();
	} finally {
		release();
	}
};
