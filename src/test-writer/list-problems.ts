import { type CompiledSlice, matchesPath } from "../core/index.ts";
import type { TestList } from "./test-writer-types.ts";

function addTestOwner(
	ownersByTest: Map<string, CompiledSlice[]>,
	oracle: string,
	slice: CompiledSlice,
): void {
	const owners = ownersByTest.get(oracle) ?? [];
	if (!owners.includes(slice)) {
		owners.push(slice);
		ownersByTest.set(oracle, owners);
	}
}

function collectTestOwners(
	slices: readonly CompiledSlice[],
	list: TestList,
	fileExists: (path: string) => boolean,
	problems: string[],
): Map<string, CompiledSlice[]> {
	const ownersByTest = new Map<string, CompiledSlice[]>();
	for (const slice of slices) {
		for (const oracle of slice.harness.readonly_oracle_paths) {
			addTestOwner(ownersByTest, oracle, slice);
			if (!list.files.has(oracle) && !fileExists(oracle)) {
				problems.push(`Slice ${slice.id} names missing test file ${oracle}`);
			}
		}
	}
	return ownersByTest;
}

function checkTestOwnership(
	list: TestList,
	ownersByTest: Map<string, CompiledSlice[]>,
	problems: string[],
): void {
	for (const [file] of list.files) {
		const owners = ownersByTest.get(file) ?? [];
		if (owners.length === 0) {
			problems.push(`Test file ${file} is not claimed by any slice`);
		} else if (owners.length > 1) {
			const ids = owners.map((slice) => slice.id).join(", ");
			problems.push(`Test file ${file} is shared by multiple slices: ${ids}`);
		}
	}
}

function checkSliceWritePermissions(
	slice: CompiledSlice,
	list: TestList,
	problems: string[],
): void {
	const { allowed_write_globs: globs } = slice.harness;
	for (const oracle of slice.harness.readonly_oracle_paths) {
		const listed = list.files.get(oracle);
		if (!listed) continue;
		for (const judged of listed.judges) {
			if (!globs.some((glob) => glob === judged || matchesPath(judged, glob))) {
				problems.push(
					`Slice ${slice.id} may not write ${judged} judged by ${oracle}`,
				);
			}
		}
	}
}

/** Names each new contract file that no test judges. Only the plan can mend that, never another cut. */
export function contractProblems(
	list: TestList,
	fileExists: (path: string) => boolean,
): string[] {
	const problems: string[] = [];
	const judgedFiles = new Set<string>();
	for (const listed of list.files.values()) {
		for (const judged of listed.judges) {
			judgedFiles.add(judged);
		}
	}
	for (const contract of list.contracts.keys()) {
		if (!judgedFiles.has(contract) && !fileExists(contract)) {
			problems.push(`Contract file ${contract} is not judged by any test file`);
		}
	}
	return problems;
}

/** Names the faults between a list of tests and the slices cut from its plan. */
export function listProblems(
	list: TestList,
	slices: readonly CompiledSlice[],
	fileExists: (path: string) => boolean,
): string[] {
	const problems: string[] = [];
	const ownersByTest = collectTestOwners(slices, list, fileExists, problems);
	checkTestOwnership(list, ownersByTest, problems);
	for (const slice of slices) {
		checkSliceWritePermissions(slice, list, problems);
	}
	return [...problems, ...contractProblems(list, fileExists)];
}
