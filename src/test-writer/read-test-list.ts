import {
	isInsideRepo,
	isOffLimits,
	type ListedFile,
	type ListedTest,
} from "../core/index.ts";
import type { TestList } from "./test-writer-types.ts";

export type ReadTestListResult =
	| { readonly ok: true; readonly value: TestList }
	| { readonly ok: false; readonly problems: readonly string[] };

type SectionKind = "contract" | "language" | "tests";

interface SectionBlock {
	readonly kind: SectionKind;
	readonly level: number;
	readonly lines: readonly string[];
}

interface FenceState {
	readonly char: string;
	readonly length: number;
}

interface Heading {
	readonly level: number;
	readonly text: string;
}

interface CollectTestsState {
	readonly files: Map<string, ListedFile>;
	readonly seenTestNames: Set<string>;
	readonly reportedDuplicates: Set<string>;
	readonly problems: string[];
}

const SECTION_NAMES: Readonly<Record<string, SectionKind>> = {
	contract: "contract",
	"test language": "language",
	tests: "tests",
};

function updateFence(
	line: string,
	fence: FenceState | null,
): { readonly fence: FenceState | null; readonly isFenceLine: boolean } {
	const trimmed = line.trim();
	if (fence === null) {
		const openMatch = /^(`{3,}|~{3,})/.exec(trimmed);
		if (openMatch?.[1] !== undefined) {
			return {
				fence: { char: openMatch[1][0] ?? "`", length: openMatch[1].length },
				isFenceLine: true,
			};
		}
		return { fence: null, isFenceLine: false };
	}

	const closePattern = new RegExp(`^\\${fence.char}{${fence.length},}\\s*$`);
	if (closePattern.test(trimmed)) {
		return { fence: null, isFenceLine: true };
	}
	return { fence, isFenceLine: false };
}

function parseHeading(line: string): Heading | null {
	const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
	if (match?.[1] === undefined || match[2] === undefined) {
		return null;
	}
	return { level: match[1].length, text: match[2].trim() };
}

function nextFenceAndHeading(
	line: string,
	fence: FenceState | null,
): { readonly fence: FenceState | null; readonly heading: Heading | null } {
	const fenceUpdate = updateFence(line, fence);
	if (fenceUpdate.fence !== null || fenceUpdate.isFenceLine) {
		return { fence: fenceUpdate.fence, heading: null };
	}
	return { fence: null, heading: parseHeading(line) };
}

function matchSectionHeading(
	heading: Heading | null,
	current: SectionBlock | null,
): { kind: SectionKind; level: number; lines: string[] } | "close" | null {
	if (heading === null) {
		return null;
	}
	const kind = SECTION_NAMES[heading.text.toLowerCase()];
	if (kind !== undefined && heading.level <= 2) {
		return { kind, level: heading.level, lines: [] };
	}
	if (current !== null && heading.level <= current.level) {
		return "close";
	}
	return null;
}

function splitSections(lines: readonly string[]): readonly SectionBlock[] {
	const sections: SectionBlock[] = [];
	let current: { kind: SectionKind; level: number; lines: string[] } | null =
		null;
	let fence: FenceState | null = null;

	for (const line of lines) {
		const step = nextFenceAndHeading(line, fence);
		fence = step.fence;
		const next = matchSectionHeading(step.heading, current);
		if (next === null) {
			current?.lines.push(line);
			continue;
		}
		if (current !== null) {
			sections.push(current);
		}
		current = next === "close" ? null : next;
	}

	if (current !== null) {
		sections.push(current);
	}
	return sections;
}

function splitSubheadings(
	lines: readonly string[],
	targetLevel: number,
): {
	readonly preamble: readonly string[];
	readonly blocks: ReadonlyArray<{
		readonly title: string;
		readonly lines: readonly string[];
	}>;
} {
	const preamble: string[] = [];
	const blocks: Array<{ title: string; lines: string[] }> = [];
	let current: { title: string; lines: string[] } | null = null;
	let fence: FenceState | null = null;

	for (const line of lines) {
		const step = nextFenceAndHeading(line, fence);
		fence = step.fence;
		if (step.heading !== null && step.heading.level === targetLevel) {
			if (current !== null) {
				blocks.push(current);
			}
			current = { title: step.heading.text, lines: [] };
			continue;
		}
		const target = current === null ? preamble : current.lines;
		target.push(line);
	}

	if (current !== null) {
		blocks.push(current);
	}
	return { preamble, blocks };
}

function extractFencedCode(lines: readonly string[]): string {
	const codeBlocks: string[] = [];
	let fence: FenceState | null = null;
	let currentCode: string[] = [];

	for (const line of lines) {
		const fenceUpdate = updateFence(line, fence);
		if (fence === null && fenceUpdate.fence !== null) {
			fence = fenceUpdate.fence;
			currentCode = [];
			continue;
		}
		if (fence !== null && fenceUpdate.fence === null) {
			fence = null;
			codeBlocks.push(currentCode.join("\n"));
			continue;
		}
		if (fence !== null) {
			currentCode.push(line);
		}
	}

	return codeBlocks.join("\n").trim();
}

const isFileInRepo = (path: string): boolean =>
	isInsideRepo(path) && !/\s/.test(path) && !isOffLimits(path);

function unwrapInlineCode(text: string): string {
	const trimmed = text.trim();
	const backtickMatch = /^`(.+)`$/.exec(trimmed);
	if (backtickMatch?.[1] !== undefined) {
		return backtickMatch[1];
	}
	return trimmed;
}

function extractThenAssertion(
	thenBody: string,
	remainingLines: readonly string[],
): string | null {
	const inline = unwrapInlineCode(thenBody);
	if (inline.length > 0) {
		return inline;
	}
	const fenced = extractFencedCode(remainingLines);
	return fenced.length > 0 ? fenced : null;
}

function parseTestEntry(lines: readonly string[]): {
	readonly entry: string;
	readonly assertion: string | null;
	readonly passesAlready: boolean;
} {
	const entry = lines.join("\n").trim();
	let assertion: string | null = null;
	let passesAlready = false;
	let fence: FenceState | null = null;

	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i] ?? "";
		const fenceUpdate = updateFence(line, fence);
		fence = fenceUpdate.fence;
		if (fence !== null || fenceUpdate.isFenceLine) {
			continue;
		}

		const trimmed = line.trim();
		const thenMatch = /^(?:[-*]\s+)?Then:\s*(.*)$/i.exec(trimmed);
		if (thenMatch !== null) {
			assertion =
				extractThenAssertion(thenMatch[1] ?? "", lines.slice(i + 1)) ??
				assertion;
			continue;
		}

		if (/^(?:[-*]\s+)?Passes already:(?!\s*(?:no|false)\b)/i.test(trimmed)) {
			passesAlready = true;
		}
	}

	return { entry, assertion, passesAlready };
}

function parseJudges(lines: readonly string[]): readonly string[] {
	const judges: string[] = [];
	let fence: FenceState | null = null;

	for (const line of lines) {
		const fenceUpdate = updateFence(line, fence);
		fence = fenceUpdate.fence;
		if (fence !== null || fenceUpdate.isFenceLine) {
			continue;
		}
		const match = /^(?:[-*]\s+)?Judges:\s*(.+)$/i.exec(line.trim());
		if (match?.[1] !== undefined) {
			for (const item of match[1].split(",")) {
				const trimmed = unwrapInlineCode(item);
				if (trimmed.length > 0) {
					judges.push(trimmed);
				}
			}
		}
	}

	return judges;
}

function collectContracts(
	section: SectionBlock,
	contracts: Map<string, string>,
	problems: string[],
): void {
	const { blocks } = splitSubheadings(section.lines, section.level + 1);
	for (const block of blocks) {
		const path = unwrapInlineCode(block.title);
		const code = extractFencedCode(block.lines);
		if (!isFileInRepo(path)) {
			problems.push(`"${path}" is not a contract file inside the repo.`);
		}
		if (contracts.has(path)) {
			problems.push(`Contract file "${path}" is given twice.`);
		}
		if (code.length === 0) {
			problems.push(`Contract file "${path}" has no code.`);
		}
		contracts.set(path, code);
	}
}

function recordTestName(
	name: string,
	seenTestNames: Set<string>,
	reportedDuplicates: Set<string>,
	problems: string[],
): void {
	if (!seenTestNames.has(name)) {
		seenTestNames.add(name);
		return;
	}
	if (!reportedDuplicates.has(name)) {
		problems.push(`Repeated test name "${name}".`);
		reportedDuplicates.add(name);
	}
}

function collectTestFile(
	fileBlock: { readonly title: string; readonly lines: readonly string[] },
	testHeadingLevel: number,
	state: CollectTestsState,
): void {
	const filePath = unwrapInlineCode(fileBlock.title);
	if (!isFileInRepo(filePath)) {
		state.problems.push(`"${filePath}" is not a test file inside the repo.`);
	}
	if (state.files.has(filePath)) {
		state.problems.push(`Test file "${filePath}" is listed twice.`);
	}

	const { preamble, blocks: testBlocks } = splitSubheadings(
		fileBlock.lines,
		testHeadingLevel,
	);
	const judges = parseJudges(preamble);
	if (judges.length === 0) {
		state.problems.push(`Test file "${filePath}" has no Judges line.`);
	}
	const wrong = judges.filter((path) => !isFileInRepo(path));
	if (wrong.length > 0) {
		state.problems.push(
			`The Judges line of "${filePath}" must name the source files it judges, not: ${wrong.join(", ")}`,
		);
	}
	if (testBlocks.length === 0) {
		state.problems.push(`Test file "${filePath}" has no tests.`);
	}

	const tests: ListedTest[] = [];
	for (const testBlock of testBlocks) {
		const name = testBlock.title;
		recordTestName(
			name,
			state.seenTestNames,
			state.reportedDuplicates,
			state.problems,
		);
		const parsed = parseTestEntry(testBlock.lines);
		if (parsed.assertion === null) {
			state.problems.push(`Test "${name}" has no Then.`);
		} else {
			tests.push({
				name,
				entry: parsed.entry,
				assertion: parsed.assertion,
				passesAlready: parsed.passesAlready,
			});
		}
	}

	state.files.set(filePath, { judges, tests });
}

export function readTestList(plan: string): ReadTestListResult {
	const normalizedPlan = plan.replace(/\r\n/g, "\n");
	const sections = splitSections(normalizedPlan.split("\n"));
	const problems: string[] = [];

	const contracts = new Map<string, string>();
	let language = "";
	const state: CollectTestsState = {
		files: new Map<string, ListedFile>(),
		seenTestNames: new Set<string>(),
		reportedDuplicates: new Set<string>(),
		problems,
	};

	for (const section of sections) {
		if (section.kind === "contract") {
			collectContracts(section, contracts, problems);
		} else if (section.kind === "language") {
			language = section.lines.join("\n").trim();
		} else if (section.kind === "tests") {
			const { blocks: fileBlocks } = splitSubheadings(
				section.lines,
				section.level + 1,
			);
			for (const fileBlock of fileBlocks) {
				collectTestFile(fileBlock, section.level + 2, state);
			}
		}
	}

	if (problems.length > 0) {
		return { ok: false, problems };
	}

	return {
		ok: true,
		value: {
			contracts,
			language,
			files: state.files,
		},
	};
}
