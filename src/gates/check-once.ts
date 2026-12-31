import { UnreliableCheckError } from "./broken-tool.ts";
import type { GateResult, SavedResults } from "./gate-types.ts";

export const checkOnce = async ({
	keyOf,
	results,
	run,
	fresh,
}: {
	readonly keyOf: () => Promise<string>;
	readonly results: SavedResults;
	readonly run: () => Promise<GateResult>;
	readonly fresh: boolean;
}): Promise<GateResult> => {
	const key = await keyOf();
	const saved = await results.get(key);
	if (!fresh && saved) {
		return saved;
	}
	const result = await run();
	const keyAfter = await keyOf();
	if (keyAfter === key) {
		if (saved && saved.passed !== result.passed) {
			const failed = saved.passed ? result : saved;
			if (!failed.passed) {
				throw new UnreliableCheckError(
					failed.packet.items.map((item) => `${item.file}: ${item.message}`),
				);
			}
		}
		await results.put(key, result);
	}
	return result;
};
