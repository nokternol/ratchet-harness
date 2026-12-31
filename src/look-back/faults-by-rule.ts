import {
	type CompiledSlice,
	ComplexityGradeSchema,
	type FailurePacket,
} from "../core/index.ts";
import type { TryRecord } from "../execution/index.ts";

/** A reply that could not be used at all, so that no check ran. */
const isHandIn = ({ items }: FailurePacket): boolean =>
	items.every(({ code }) => code === "HAND_IN");

const wasCutOff = ({ result, replies }: TryRecord): boolean => {
	const last = replies.at(-1)?.trim();
	if (last === undefined || !("packet" in result)) return false;
	/** A model that thinks up to the limit has nothing left to answer with. */
	const hasNoEnd = !last || (last.startsWith("{") && !last.endsWith("}"));
	return isHandIn(result.packet) && hasNoEnd;
};

/** What the harness certainly did to one model's tries that made the right answer unlikely. */
export const faultsByRule = (
	{ complexity }: CompiledSlice,
	tries: readonly TryRecord[],
): string[] => {
	/** Harder work lets the model open files for itself. */
	const mustBeShown = complexity === ComplexityGradeSchema.enum.T1_MECHANICAL;
	const faults = tries.flatMap((record) => [
		...(mustBeShown ? record.unseen : []).map(
			(file) => `A failure named ${file}, which the model was never shown`,
		),
		...(wasCutOff(record)
			? [
					"A reply was empty or cut off, which is what the limit on its length does",
				]
			: []),
	]);
	return [...new Set(faults)];
};

/** Signs that the limit on tries came too soon. They prove nothing alone. */
export const signsOfTheLimit = (tries: readonly TryRecord[]): string[] => {
	const next = tries.at(-1)?.next;
	if (!next || !("reason" in next) || !/all its tries/.test(next.reason))
		return [];
	const packets = tries.flatMap(({ result }) =>
		"packet" in result && !isHandIn(result.packet) ? [result.packet] : [],
	);
	const last = packets.at(-1);
	if (!last) return [];
	const earlier = packets.slice(0, -1);
	const signs: string[] = [];
	const isBest = earlier.every(
		({ stage, total_count }) =>
			stage === last.stage && total_count > last.total_count,
	);
	if (earlier.length > 0 && isBest)
		signs.push("The last try was the nearest yet when the tries ran out");
	if (packets.every(({ stage }) => stage === "build" || stage === "lint"))
		signs.push("The tries ran out before any test was run");
	return signs;
};
