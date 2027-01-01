import type { Sandbox } from "../../src/execution/execution-types.ts";

/** A sandbox in memory that holds these files. It may write only what it is told to. */
export const aSandbox = ({
	files = {},
	writable = ["src/login.ts"],
}: {
	readonly files?: Readonly<Record<string, string>>;
	readonly writable?: readonly string[];
} = {}): Sandbox => {
	const before = new Map(Object.entries(files));
	const now = new Map(before);
	const allowed = new Set(writable);
	const changed = new Set<string>();
	return {
		read(path) {
			const text = now.get(path);
			return text === undefined
				? { ok: false, reason: `There is no ${path}` }
				: { ok: true, text };
		},
		write(path, text) {
			if (!allowed.has(path))
				return { ok: false, reason: `You may not write ${path}` };
			now.set(path, text);
			changed.add(path);
			return { ok: true };
		},
		writeAll(files) {
			const refused = [...files.keys()].filter((path) => !allowed.has(path));
			if (refused.length > 0)
				return {
					ok: false,
					reason: refused.map((path) => `You may not write ${path}`).join("\n"),
				};
			for (const [path, text] of files) this.write(path, text);
			return { ok: true };
		},
		widen(paths) {
			for (const path of paths) allowed.add(path);
		},
		changes: () =>
			[...changed].map((path) => ({
				path,
				before: before.get(path),
				after: now.get(path) ?? "",
			})),
		restore() {
			now.clear();
			changed.clear();
			for (const [path, text] of before) now.set(path, text);
		},
	};
};
