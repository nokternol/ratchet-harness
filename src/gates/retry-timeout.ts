import { TimedOutError } from "../core/index.ts";

export const retryTimeout = async <T>(run: () => Promise<T>): Promise<T> => {
	try {
		return await run();
	} catch (err) {
		if (!(err instanceof TimedOutError)) {
			throw err;
		}
		return run();
	}
};
