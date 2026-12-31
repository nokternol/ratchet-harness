import {
	existsSync,
	lstatSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
	CONFIG_FILES,
	isInsideRepo,
	isOffLimits,
	matchesPath,
} from "../core/index.ts";
import type {
	FileChange,
	ReadResult,
	Sandbox,
	SandboxRules,
	WriteResult,
} from "./execution-types.ts";

const covers = (patterns: Iterable<string>, path: string): boolean =>
	[...patterns].some((pattern) => matchesPath(path, pattern));

const isLink = (path: string): boolean => {
	try {
		return lstatSync(path).isSymbolicLink();
	} catch {
		return false;
	}
};

export class SliceSandbox implements Sandbox {
	private readonly rules: SandboxRules;
	private readonly writable: Set<string>;
	private readonly changed = new Map<string, FileChange>();

	constructor(rules: SandboxRules) {
		this.rules = rules;
		this.writable = new Set(rules.writable);
	}

	widen(paths: readonly string[]): void {
		for (const path of paths) this.writable.add(path);
	}

	read(path: string): ReadResult {
		const reason = this.unreachable(path);
		if (reason) return { ok: false, reason };
		try {
			return { ok: true, text: readFileSync(this.onDisk(path), "utf8") };
		} catch {
			return { ok: false, reason: `There is no file ${path}` };
		}
	}

	write(path: string, text: string): WriteResult {
		const reason = this.unreachable(path) ?? this.unwritable(path);
		if (reason) return { ok: false, reason };
		const earlier = this.changed.get(path);
		const now = this.read(path);
		if (!now.ok && existsSync(this.onDisk(path)))
			return { ok: false, reason: `${path} cannot be read, so not put back` };
		const before = earlier ? earlier.before : now.ok ? now.text : undefined;
		try {
			mkdirSync(dirname(this.onDisk(path)), { recursive: true });
			/** Noted first, so that a write that fails part way is put back too. */
			this.changed.set(path, { path, before, after: text });
			writeFileSync(this.onDisk(path), text);
		} catch {
			return { ok: false, reason: `${path} cannot be a file here` };
		}
		return { ok: true };
	}

	changes(): FileChange[] {
		return [...this.changed.values()];
	}

	restore(): void {
		const stuck: string[] = [];
		for (const { path, before } of this.changed.values()) {
			try {
				if (before === undefined) rmSync(this.onDisk(path), { force: true });
				else writeFileSync(this.onDisk(path), before);
			} catch {
				stuck.push(path);
			}
		}
		this.changed.clear();
		if (stuck.length > 0)
			throw new Error(`These could not be put back: ${stuck.join(", ")}`);
	}

	private onDisk(path: string): string {
		return join(this.rules.repoRoot, path);
	}

	/** Why nothing may touch this path, if so. */
	private unreachable(path: string): string | undefined {
		if (!isInsideRepo(path)) return `${path} is not a plain path in the repo`;
		const parts = path.split("/");
		if (isOffLimits(path)) return `${path} is in a folder that is off limits`;
		const linked = parts.some((_, i) =>
			isLink(this.onDisk(parts.slice(0, i + 1).join("/"))),
		);
		return linked ? `${path} goes through a link` : undefined;
	}

	private unwritable(path: string): string | undefined {
		if (covers(this.rules.oracles, path))
			return `${path} is a test, which you may not change`;
		if (
			CONFIG_FILES.includes(path) ||
			(covers(this.rules.oneWayDoors, path) && !this.writable.has(path))
		)
			return `${path} decides how work is checked, so you may not change it`;
		return covers(this.writable, path)
			? undefined
			: `You may not write ${path}`;
	}
}
