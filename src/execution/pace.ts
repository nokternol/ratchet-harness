const MINUTE = 60_000;

/** What decides how long a build may take, apart from the limits in a plan's grades. docs/throughput.md lists them all, with what each has been seen to do. */
export const PACE = {
	/** Turns in a row that bring a model nothing new before its work is taken as it is. */
	idleTurns: 3,
	/** How long one try may go on asking for turns. Its work is then taken as it is. */
	mostTryMs: 20 * MINUTE,
	/** Mends of what a stuck model is given, before the next model carries on. */
	triagePatches: 2,
	/** Rounds of tests added for what mutation testing finds. */
	gapRounds: 3,
	/** Checks of all that looks built, each without what the last one found broken. */
	togetherRounds: 3,
} as const;
