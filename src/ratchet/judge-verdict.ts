import {
	CONFIG_FILES,
	isExactFile,
	isInsideRepo,
	matchesPath,
} from "../core/index.ts";
import {
	PatchKind,
	type RatchetStep,
	type SliceLimits,
	StepKind,
	type TriageVerdict,
} from "./ratchet-types.ts";

const isProtectedPath = (path: string, limits: SliceLimits): boolean => {
	if (limits.isIgnored(path)) return true;
	const protectedGlobs = [
		...CONFIG_FILES,
		...limits.oneWayDoors,
		...limits.oracles,
	];
	return protectedGlobs.some((glob) => matchesPath(path, glob));
};

const judgeMissingContext = (
	missingPaths: readonly string[],
	limits: SliceLimits,
): RatchetStep => {
	const paths = missingPaths.filter(
		(path) =>
			isInsideRepo(path) &&
			limits.fileExists(path) &&
			!limits.isIgnored(path) &&
			!limits.shown.includes(path),
	);
	if (paths.length === 0) {
		return {
			kind: StepKind.escalate,
			reason: `The files it is said to need are missing or already shown: ${missingPaths.join(", ")}`,
		};
	}
	return {
		kind: StepKind.patch,
		patch: { kind: PatchKind.showFiles, paths },
	};
};

const judgeScopeTooNarrow = (
	globs: readonly string[],
	crossesOneWayDoor: boolean,
	why: string,
	limits: SliceLimits,
): RatchetStep => {
	if (crossesOneWayDoor) {
		return {
			kind: StepKind.abort,
			reason: `Changing ${globs.join(", ")} would be hard to undo: ${why}`,
		};
	}
	const blocked = globs.find((glob) => isProtectedPath(glob, limits));
	if (blocked !== undefined) {
		return {
			kind: StepKind.abort,
			reason: `Wider scope reaches protected file: ${blocked}`,
		};
	}
	const paths = globs.filter(
		(glob) =>
			isExactFile(glob) &&
			isInsideRepo(glob) &&
			!limits.writable.some((w) => matchesPath(glob, w)),
	);
	if (paths.length === 0) {
		return {
			kind: StepKind.escalate,
			reason: `The files it is said to need cannot be given: ${globs.join(", ")}`,
		};
	}
	return {
		kind: StepKind.patch,
		patch: { kind: PatchKind.widenScope, paths },
	};
};

export const judgeVerdict = (
	verdict: TriageVerdict,
	limits: SliceLimits,
): RatchetStep => {
	switch (verdict.cause) {
		case "ORACLE_DEFECT":
			return {
				kind: StepKind.abort,
				reason: `${verdict.oracle_path}: ${verdict.contradiction}`,
			};
		case "MODEL_CEILING":
			return {
				kind: StepKind.escalate,
				reason: verdict.reason,
			};
		case "MISSING_CONTEXT":
			return judgeMissingContext(verdict.missing_paths, limits);
		case "SCOPE_TOO_NARROW":
			return judgeScopeTooNarrow(
				verdict.additional_write_globs,
				verdict.crosses_one_way_door,
				verdict.reason,
				limits,
			);
	}
};
