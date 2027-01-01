import type { FailurePacket } from "../core/index.ts";
import type { FileChange, Sandbox } from "./execution-types.ts";

/** In the order they are run. Work that gets to a later check has passed the ones before. */
const STAGES: readonly string[] = ["build", "lint", "test", "mutation"];

interface Work {
	readonly packet: FailurePacket;
	readonly files: readonly FileChange[];
}

/** A check of the project's own has no known place in the order, so work that fails it is not called worse. */
const isWorse = (now: FailurePacket, best: FailurePacket): boolean => {
	if (now.stage === best.stage) return now.total_count > best.total_count;
	const places = [now, best].map(({ stage }) => STAGES.indexOf(stage));
	const [here = -1, there = -1] = places;
	return here !== -1 && here < there;
};

/** Remembers the best work so far, so that a model that wrecks a file does not hand the wreck to the next one. A model goes on from its own work, better or worse, as some things get worse before they get better. */
export const bestWork = (start: FailurePacket, sandbox: Sandbox) => {
	let best: Work = { packet: start, files: [] };
	let hasWork = false;
	return {
		/** Told of each try that was checked. */
		checked: (packet: FailurePacket): void => {
			/** With nothing built, a project often fails a later check than half-done work does. */
			const canCompare = hasWork || packet.stage === best.packet.stage;
			if (canCompare && isWorse(packet, best.packet)) return;
			best = { packet, files: sandbox.changes() };
			hasWork = true;
		},
		/** Puts the best work back, and gives what it still failed. Nothing, when no work was better than none. */
		goBack: (): FailurePacket | undefined => {
			sandbox.restore();
			for (const { path, after } of best.files) sandbox.write(path, after);
			return hasWork ? best.packet : undefined;
		},
	};
};
