import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const inEmptyFolder = async <T>(
	work: (folder: string) => Promise<T>,
): Promise<T> => {
	const folder = await mkdtemp(join(tmpdir(), "ratchet-"));
	try {
		return await work(folder);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
};
