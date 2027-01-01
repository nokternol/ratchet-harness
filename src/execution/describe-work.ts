import type { CompiledSlice } from "../core/index.ts";

export const describeWork = (work: {
	readonly slice: CompiledSlice;
	/** What the plan says of the files it writes, by path. */
	readonly agreed?: ReadonlyMap<string, string> | undefined;
	readonly writable: readonly string[];
	readonly tests: readonly { readonly path: string; readonly text: string }[];
	readonly files: readonly { readonly path: string; readonly text: string }[];
	readonly signatures: string;
	readonly failure?: string | undefined;
}): string => {
	const lines: string[] = [];

	lines.push(`# Goal: ${work.slice.alm.plain_english_deliverable}`);

	for (const criterion of work.slice.alm.acceptance_criteria) {
		lines.push(`- ${criterion}`);
	}

	for (const [path, text] of work.agreed ?? [])
		lines.push("", `# What was agreed for ${path}`, text);

	lines.push("", "# You may write", ...work.writable, "");

	for (const file of work.files) {
		lines.push(`# Current contents: ${file.path}`);
		lines.push(file.text);
		lines.push("");
	}

	for (const test of work.tests) {
		lines.push(`# Test: ${test.path}`);
		lines.push(test.text);
		lines.push("");
	}

	if (work.signatures) {
		lines.push(`# Types:`);
		lines.push(work.signatures);
		lines.push("");
	}

	if (work.failure) {
		lines.push(work.failure);
	}

	return lines.join("\n");
};
