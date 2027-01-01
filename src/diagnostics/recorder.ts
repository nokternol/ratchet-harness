import { basename } from "node:path";
import type { LlmClient } from "../core/index.ts";
import type { RunTool } from "../gates/index.ts";

/** One call out of the harness, from its start to its end. */
export interface Call {
	readonly id: number;
	readonly kind: "model" | "command";
	readonly name: string;
	/** Milliseconds from the start of the recording. */
	readonly from: number;
	/** None while it runs. */
	readonly to?: number;
	/** What it was given, whole. */
	readonly sent: unknown;
	/** What it gave back, whole. */
	readonly got?: unknown;
	/** Why it gave nothing back. */
	readonly error?: string;
}

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

/** Records whatever goes through it, and changes nothing. It holds no view on what matters. */
export const recorder = (
	/** Told when a call starts, and again when it ends. */
	onCall: (call: Call) => void,
	now: () => number = () => performance.now(),
) => {
	const startedAt = now();
	const calls = new Map<number, Call>();
	const at = () => now() - startedAt;
	const keep = (call: Call): void => {
		calls.set(call.id, call);
		onCall(call);
	};
	const around = async <T>(
		kind: Call["kind"],
		name: string,
		sent: unknown,
		work: () => Promise<T>,
	): Promise<T> => {
		const call: Call = { id: calls.size + 1, kind, name, from: at(), sent };
		keep(call);
		try {
			const got = await work();
			keep({ ...call, to: at(), got });
			return got;
		} catch (error) {
			keep({ ...call, to: at(), error: messageOf(error) });
			throw error;
		}
	};
	return {
		tool:
			(runTool: RunTool): RunTool =>
			(command) =>
				around(
					"command",
					[command.tool, ...command.args].map((one) => basename(one)).join(" "),
					command,
					() => runTool(command),
				),
		model: (name: string, client: LlmClient): LlmClient => ({
			...client,
			complete: (request) =>
				around("model", name, request, () => client.complete(request)),
		}),
		calls: (): readonly Call[] => [...calls.values()],
		at,
	};
};
export type Recorder = ReturnType<typeof recorder>;
