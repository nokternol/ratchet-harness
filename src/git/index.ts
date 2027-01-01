/** All that Ratchet asks git. It takes and gives plain data, so a test can put its own answers in place of it. */
export {
	changedSince,
	commitNamed,
	contentHashes,
	deletedFiles,
	type FoundLine,
	findLines,
	repoFiles,
	startRepo,
	textAt,
} from "./git.ts";
