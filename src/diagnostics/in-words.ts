import type { ModelReply } from "../core/index.ts";
import type { Call } from "./recorder.ts";

/** The most characters of a name or an error in one line. */
const ROOM = 60;

const short = (text: string): string => {
	const line = text.replace(/\s+/g, " ").trim();
	return line.length <= ROOM ? line : `${line.slice(0, ROOM - 1)}…`;
};
const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;
const clock = (ms: number): string => {
	const whole = Math.floor(ms / 1000);
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const exitOf = ({ got }: Call): number | undefined =>
	typeof got === "object" && got !== null && "exitCode" in got
		? Number(got.exitCode)
		: undefined;

const endOf = (call: Call): string => {
	if (call.error !== undefined) return `failed: ${short(call.error)}`;
	if (call.kind === "command") return `exit ${exitOf(call)}`;
	const { text, isCut } = call.got as ModelReply;
	return `gave ${text.length} characters${isCut ? ", cut off at its length limit" : ""}`;
};

/** One line for a call that has started, still runs or has ended. */
export const eventInWords = (call: Call, at = call.to ?? call.from): string => {
	const head = `${clock(at)} ${call.kind} ${short(call.name)}`;
	if (call.to !== undefined)
		return `${head}: ${seconds(call.to - call.from)}, ${endOf(call)}`;
	return at === call.from
		? `${head}: started`
		: `${head}: no answer yet, ${seconds(at - call.from)}`;
};

/** The most characters of what one call was given or gave, when it is one of many. */
const PART = 3000;

const part = (value: unknown): string => {
	const text =
		typeof value === "string" ? value : (JSON.stringify(value) ?? "");
	return text.length <= PART
		? text
		: `${text.slice(0, PART / 2)} [left out: ${text.length - PART} characters] ${text.slice(-PART / 2)}`;
};

/** One call as JSON, with the start and end of what went in and came out. */
export const callInFull = ({ sent, got, ...call }: Call): string =>
	JSON.stringify({ ...call, sent: part(sent), got: part(got) });

/** The times when no call was running, longest first. */
const quietTimes = (calls: readonly Call[], end: number) => {
	const quiet: { from: number; ms: number; after: string }[] = [];
	let busyTo = 0;
	let after = "the start";
	for (const { from, to, name } of calls.toSorted((a, b) => a.from - b.from)) {
		if (from > busyTo) quiet.push({ from: busyTo, ms: from - busyTo, after });
		if ((to ?? end) >= busyTo) {
			busyTo = to ?? end;
			after = name;
		}
	}
	if (end > busyTo) quiet.push({ from: busyTo, ms: end - busyTo, after });
	return quiet.toSorted((a, b) => b.ms - a.ms);
};

/** Where the time went. It gives no cause. */
export const summaryOf = (calls: readonly Call[], end: number): string[] => {
	const groups = Map.groupBy(calls, ({ kind, name }) =>
		kind === "model" ? `model ${name}` : `command ${name.split(" ")[0]}`,
	);
	const rows = [...groups].map(([name, own]) => ({
		name,
		count: own.length,
		ms: own.reduce((sum, { from, to }) => sum + (to ?? end) - from, 0),
		failed: own.filter(({ error }) => error !== undefined).length,
		refused: own.filter((call) => (exitOf(call) ?? 0) !== 0).length,
		open: own.filter(({ to }) => to === undefined).length,
	}));
	const quiet = quietTimes(calls, end);
	const [longest] = quiet;
	return [
		`Took ${seconds(end)}`,
		...rows
			.toSorted((a, b) => b.ms - a.ms)
			.map(({ name, count, ms, failed, refused, open }) =>
				[
					`  ${name}: ${count} calls, ${seconds(ms)}`,
					...(failed ? [`${failed} failed`] : []),
					...(refused ? [`${refused} ended with an error code`] : []),
					...(open ? [`${open} never ended`] : []),
				].join(", "),
			),
		`  no call running: ${seconds(quiet.reduce((sum, { ms }) => sum + ms, 0))}`,
		...(longest
			? [
					`  longest time with no call running: ${seconds(longest.ms)}, from ${clock(longest.from)}, after ${short(longest.after)}`,
				]
			: []),
	];
};
