import { basename } from "node:path";
import type { CompiledSlice, FailurePacket } from "../core/index.ts";
import {
	type SliceOutcome,
	SliceStatus,
	type TryRecord,
} from "../execution/index.ts";
import { StepKind } from "../ratchet/index.ts";
import { type TestTry, TRIES_AT_TESTS } from "../test-writer/index.ts";

/** The most characters of one line. */
const WIDTH = 80;
/** Seconds are shown up to here, then minutes. */
const MOST_SECONDS = 100;

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

const cut = (text: string, room: number): string =>
	text.length <= room ? text : `${text.slice(0, room - 1).trimEnd()}…`;

const lasting = (ms: number): string => {
	const seconds = Math.round(ms / 1000);
	return seconds < MOST_SECONDS
		? `${seconds}s`
		: `${Math.round(seconds / 60)}m`;
};

const plural = (count: number, word: string): string =>
	`${count} ${word}${count === 1 ? "" : "s"}`;

/** The first fault, and where it is. A fault in the reply itself has no place in the code. */
const firstFault = (
	{ stage, items }: FailurePacket,
	id: string,
): string | undefined => {
	const [item] = items;
	if (!item) return undefined;
	if (item.file === id) return oneLine(item.message);
	const line = item.line === undefined ? "" : `:${item.line}`;
	return oneLine(`${stage} ${basename(item.file)}${line} ${item.message}`);
};

/** What tells one fault from another. Its line moves as the code around it changes. */
const sameness = ({ stage, items }: FailurePacket): string =>
	JSON.stringify([stage, items[0]?.file, items[0]?.message]);

const describeFault = (
	{ result }: TryRecord,
	id: string,
	before: string | undefined,
): string => {
	if ("error" in result)
		return result.from === "model"
			? `no answer: ${oneLine(result.error)}`
			: `the check broke: ${oneLine(result.error)}`;
	if (result.passed) return "passed";
	const count = plural(result.packet.total_count, "fault");
	if (sameness(result.packet) === before) return `${count}, first as before`;
	const fault = firstFault(result.packet, id);
	return fault ? `${count}: ${fault}` : count;
};

/** Tells how a build goes, in as few characters as say it. Each line gives only what has changed, and a reader can tell from the last few what runs now. */
export const progress = ({
	slices,
	say,
	nameOf,
	now = () => performance.now(),
}: {
	/** In the order they are built. */
	readonly slices: readonly CompiledSlice[];
	readonly say: (line: string) => void;
	/** The user's name for the model that makes a try. */
	readonly nameOf: (slice: CompiledSlice, tier: number) => string;
	readonly now?: () => number;
}) => {
	const total = slices.length;
	const startedAt = now();
	let done = 0;
	let left = total;
	let partAt = startedAt;
	let lineAt = startedAt;
	/** When work on this part's tests began, for the one time that sums up all their tries. */
	let testsAt = startedAt;
	let isOpen = false;
	let tier = 0;
	let tries = 0;
	let before: string | undefined;
	let lastFault: string | undefined;
	const stopped: {
		readonly id: string;
		readonly reason: string;
		readonly fault?: string;
	}[] = [];
	const waiting = new Map<string, string>();

	const sinceLastLine = (): string => {
		const at = now();
		const time = lasting(at - lineAt);
		lineAt = at;
		return time;
	};
	const totals = () => `${done} done, ${left} left`;
	const inAll = () => `${lasting(now() - partAt)} in all`;

	return {
		looking: (count: number) =>
			say(`Checking ${plural(count, "part")} that have their tests`),

		/** What needs no work is one number, not a line each. */
		ready: (ids: readonly string[]) => {
			done = ids.length;
			left = total - done;
			say(`${plural(total, "part")}: ${done} done`);
		},

		start: (slice: CompiledSlice) => {
			partAt = now();
			lineAt = partAt;
			testsAt = partAt;
			isOpen = true;
			tier = 0;
			tries = 0;
			before = undefined;
			lastFault = undefined;
			const place = slices.findIndex(({ id }) => id === slice.id) + 1;
			say(`[${place}/${total}] ${slice.id}: ${nameOf(slice, 0)}`);
		},

		testsWritten: () => {
			say(`  its tests written, ${lasting(now() - testsAt)}`);
			lineAt = now();
		},

		/** A try that is kept needs no line, as the tests are then written. */
		testTried: ({ attempt, faults }: TestTry, name: string) => {
			const [first] = faults;
			if (first === undefined) return;
			const head = `  tests ${attempt}/${TRIES_AT_TESTS} ${name} ${sinceLastLine()}, `;
			const what = `${plural(faults.length, "fault")}: ${oneLine(first)}`;
			say(`${head}${cut(what, WIDTH - head.length)}`);
		},

		tried: (slice: CompiledSlice, record: TryRecord) => {
			if (record.tier !== tier) tries = 0;
			tier = record.tier;
			tries += 1;
			const limit = slice.harness.max_ratchet_iterations;
			const head = `  ${tries}/${limit} ${sinceLastLine()} `;
			/** How it ended says the rest. */
			if ("passed" in record.result && record.result.passed) {
				done += 1;
				left -= 1;
				isOpen = false;
				say(`${head}passed, ${inAll()}. ${totals()}`);
				return;
			}
			const { next } = record;
			const tail =
				next?.kind === StepKind.escalate
					? `; now ${nameOf(slice, tier + 1)}`
					: "";
			const what = describeFault(record, slice.id, before);
			say(`${head}${cut(what, WIDTH - head.length - tail.length)}${tail}`);
			before =
				"packet" in record.result ? sameness(record.result.packet) : undefined;
			const isRepeat = what.endsWith("first as before");
			if (!isRepeat || !lastFault) lastFault = what;
		},

		ended: (id: string, outcome: SliceOutcome) => {
			switch (outcome.status) {
				case SliceStatus.passed:
					return;
				case SliceStatus.alreadyPassing:
					/** One that was ready from the start is counted already. */
					if (!isOpen) return;
					isOpen = false;
					done += 1;
					left -= 1;
					say(`  passes already. ${totals()}`);
					return;
				case SliceStatus.stopped:
					isOpen = false;
					left -= 1;
					stopped.push({
						id,
						reason: outcome.reason,
						...(lastFault && { fault: lastFault }),
					});
					say(`  stopped, ${inAll()}. ${totals()}`);
					return;
				case SliceStatus.skipped:
					left -= 1;
					waiting.set(id, outcome.needs);
			}
		},

		/** The end of the run: the total, then each part that is not built, and why. */
		ending: (workOf: (id: string) => string | undefined = () => undefined) => {
			const time = lasting(now() - startedAt);
			const rootOf = (id: string): string => {
				const needs = waiting.get(id);
				return needs === undefined ? id : rootOf(needs);
			};
			return [
				`${done} of ${plural(total, "part")} built, ${time}`,
				...stopped.flatMap(({ id, reason, fault }) => {
					const work = workOf(id);
					const behind = [...waiting.keys()].filter(
						(one) => rootOf(one) === id,
					);
					return [
						`Not built: ${id}. ${reason}`,
						...(fault ? [`  Last fault: ${fault}`] : []),
						...(work ? [`  Its code, taken out of the project: ${work}`] : []),
						...(behind.length > 0
							? [`  Waiting for it: ${behind.join(", ")}`]
							: []),
					];
				}),
			];
		},
	};
};
