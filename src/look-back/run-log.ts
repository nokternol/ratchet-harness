import { createHash } from "node:crypto";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { CompiledSlice } from "../core/index.ts";
import type { Call } from "../diagnostics/index.ts";
import type { FileChange, TryRecord } from "../execution/index.ts";

interface Kept {
	readonly slice: CompiledSlice;
	readonly tries: TryRecord[];
}

const KeptCallSchema = z.object({
	run: z.string(),
	id: z.int(),
	kind: z.enum(["model", "command"]),
	name: z.string(),
	from: z.number(),
	to: z.number().optional(),
	sent: z.unknown().optional(),
	got: z.unknown().optional(),
	error: z.string().optional(),
});

const startFile = (id: string) => `${id}.start.json`;

/** A slice's own files as they were before it was built. Null is a file that was not there. */
const StartSchema = z.record(z.string(), z.string().nullable());
export type Start = z.infer<typeof StartSchema>;

/** How a slice stood when its trace began, if there is one. */
export const readStart = (folder: string, id: string): Start | undefined => {
	const file = join(folder, startFile(id));
	return existsSync(file)
		? StartSchema.parse(JSON.parse(readFileSync(file, "utf8")))
		: undefined;
};

/** Where the traces of one plan in one project are. Every run of it uses the same place. */
export const traceFolder = (
	parent: string,
	repoRoot: string,
	planId: string,
): string => {
	const project = createHash("sha256").update(repoRoot).digest("hex");
	return join(parent, `${planId}-${project.slice(0, 8)}`);
};

/** Keeps a trace of each slice: how its files stood, and every call made for it. A trace stays until it is cleared, so one that a broken run left is still there for the next. */
export const openRunLog = (folder: string) => {
	const kept = new Map<string, Kept>();
	const works = new Map<string, string>();
	const run = new Date().toISOString();
	let problem: string | undefined;
	/** It holds the project's code, so only its owner may read it. */
	const append = (file: string, line: object): void => {
		try {
			mkdirSync(folder, { recursive: true, mode: 0o700 });
			appendFileSync(join(folder, file), `${JSON.stringify(line)}\n`, {
				mode: 0o600,
			});
		} catch (error) {
			problem = error instanceof Error ? error.message : String(error);
		}
	};
	const callsFile = (id: string) => `${id}.calls.jsonl`;
	const remove = (...names: readonly string[]): void => {
		try {
			for (const name of names)
				rmSync(join(folder, name), { recursive: true, force: true });
		} catch (error) {
			problem = error instanceof Error ? error.message : String(error);
		}
	};
	return {
		folder,
		keep(slice: CompiledSlice, record: TryRecord): void {
			const entry = kept.get(slice.id) ?? { slice, tries: [] };
			entry.tries.push(record);
			kept.set(slice.id, entry);
		},
		/** Keeps the work of a slice that stopped, as the project does not. */
		keepWork(id: string, work: readonly FileChange[]): void {
			remove(id);
			if (work.length === 0) return;
			try {
				for (const { path, after } of work) {
					const file = join(folder, id, path);
					mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
					writeFileSync(file, after, { mode: 0o600 });
				}
				works.set(id, join(folder, id));
			} catch (error) {
				problem = error instanceof Error ? error.message : String(error);
			}
		},
		/** Keeps how a slice's files stand before it is built, so that a replay can begin there. */
		keepStart(id: string, start: Start): void {
			remove(startFile(id));
			append(startFile(id), start);
		},
		/** Keeps each call out of the harness as it starts and as it ends, so that one that never ends is seen too. */
		keepCall(id: string, { sent, ...call }: Call): void {
			const line = call.to === undefined ? { ...call, sent } : call;
			append(callsFile(id), { run, ...line });
		},
		/** Every call kept for a slice, those of earlier runs first. */
		callsOf(id: string): Call[] {
			const calls = new Map<string, Call>();
			try {
				for (const line of readFileSync(
					join(folder, callsFile(id)),
					"utf8",
				).split("\n")) {
					if (!line) continue;
					const { run: from, ...call } = KeptCallSchema.parse(JSON.parse(line));
					const key = `${from} ${call.id}`;
					const { sent } = calls.get(key) ?? call;
					calls.set(key, { ...call, sent } as Call);
				}
			} catch (error) {
				problem = error instanceof Error ? error.message : String(error);
			}
			return [...calls.values()];
		},
		/** Clears what is known to be of no more use. */
		clearTrace: (id: string): void => remove(callsFile(id), startFile(id)),
		/** Clears the code that a stopped slice left in an earlier run. */
		clearWork: (id: string): void => remove(id),
		/** Where the work of a stopped slice is, if it left any. */
		workOf: (id: string): string | undefined => works.get(id),
		all: (): readonly Kept[] => [...kept.values()],
		/** Why the log is not all on disk, if it is not. */
		problem: () => problem,
	};
};
