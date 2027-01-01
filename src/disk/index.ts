/** All that Ratchet asks of the disk. It takes and gives plain data, so a test can put its own answers in place of it. */
export {
	addText,
	filesUnder,
	freshFolder,
	isFile,
	isThere,
	linkAt,
	move,
	namesIn,
	putText,
	realPath,
	remove,
	textIn,
} from "./disk.ts";
