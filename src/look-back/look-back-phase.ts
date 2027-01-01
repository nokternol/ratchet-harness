import type { CompiledSlice, LlmClient } from "../core/index.ts";
import {
	type SliceOutcome,
	SliceStatus,
	type TryRecord,
} from "../execution/index.ts";
import { lookBack, needsLookBack, type Replayed } from "./look-back.ts";
import { type openRunLog, readStart } from "./run-log.ts";

/** What was noticed of a slice while it was built. */
export interface Watched {
	/** What each refused try at its tests was refused for, and why it stopped. */
	readonly notes: string[];
	/** Whether a model had to hand on its tests, or it stopped. */
	isTroubled: boolean;
}

/** The last part of a run. A slice that went as meant has its trace cleared. Each of the others is looked back on, and its trace is cleared once the cause is known, unless that is the harness. */
export const lookBackPhase = async ({
	slices,
	report,
	watched,
	log,
	judge,
	nameOf,
	replayStep,
	say,
	raise,
}: {
	readonly slices: readonly CompiledSlice[];
	readonly report: readonly {
		readonly id: string;
		readonly outcome: SliceOutcome;
	}[];
	readonly watched: ReadonlyMap<string, Watched>;
	readonly log: ReturnType<typeof openRunLog>;
	readonly judge: LlmClient;
	readonly nameOf: (slice: CompiledSlice, tier: number) => string;
	readonly replayStep?: ((id: string) => Promise<Replayed>) | undefined;
	readonly say: (line: string) => void;
	/** How to have the harness itself mended. */
	readonly raise: (id: string) => string;
}): Promise<void> => {
	const triesAt = (id: string): readonly TryRecord[] =>
		log.all().find(({ slice }) => slice.id === id)?.tries ?? [];
	const isTroubled = (id: string): boolean =>
		watched.get(id)?.isTroubled === true || needsLookBack(triesAt(id));

	for (const { id, outcome } of report) {
		/** One that was not reached may have a trace from an earlier run. */
		if (outcome.status === SliceStatus.skipped || isTroubled(id)) continue;
		log.clearTrace(id);
		log.clearWork(id);
	}
	const troubled = slices.filter(({ id }) => isTroubled(id));
	if (troubled.length > 0) say("Looking back at what did not go as meant");
	/** One at a time, as each may be done again. */
	for (const slice of troubled) {
		const { id } = slice;
		const { text, cause } = await lookBack(
			slice,
			triesAt(id),
			judge,
			(tier) => nameOf(slice, tier),
			{
				start: readStart(log.folder, id),
				calls: log.callsOf(id),
				notes: watched.get(id)?.notes ?? [],
				replay: replayStep && (() => replayStep(id)),
			},
		);
		say(text);
		/** Whoever mends the harness needs the trace. It goes when a later run passes. */
		if (cause === "harness") say(raise(id));
		else if (cause !== "unknown") log.clearTrace(id);
		else if (!log.problem())
			say(`- Its trace is kept for the next look back, in ${log.folder}`);
	}
};
