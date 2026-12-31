import type { Advice, FailurePacket } from "./contracts.ts";

const isStanding = ({ check, contains }: Advice): boolean =>
	check === undefined && contains === undefined;

const wordsOf = (advice: readonly Advice[]): string[] => [
	...new Set(advice.map(({ say }) => say)),
];

/** What a model is always told. */
export const standingAdvice = (advice: readonly Advice[]): string[] =>
	wordsOf(advice.filter(isStanding));

/** What a model is told because of how these checks failed. */
export const adviceOn = (
	advice: readonly Advice[],
	packets: readonly FailurePacket[],
): string[] =>
	wordsOf(
		advice.filter(
			(one) =>
				!isStanding(one) &&
				packets.some(
					({ stage, items }) =>
						(one.check ?? stage) === stage &&
						(one.contains === undefined ||
							items.some(({ code, message }) =>
								`${code} ${message}`.includes(one.contains ?? ""),
							)),
				),
		),
	);
