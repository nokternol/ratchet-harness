import type { KeyPress } from "./page-types.ts";

const QUIET_MS = 1000;

/** Tells a deliberate press from typing meant for another program: it must follow a second of quiet. */
export const quietGate = (openedAt: number): ((press: KeyPress) => boolean) => {
	let last = openedAt;
	return ({ at, held }) => {
		const quiet = at - last >= QUIET_MS;
		last = at;
		return quiet && !held;
	};
};
